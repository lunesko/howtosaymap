package com.howtosaymap.service;

import com.howtosaymap.dto.CreateRecordingRequest;
import com.howtosaymap.dto.RecordingResponse;
import com.howtosaymap.model.Recording;
import com.howtosaymap.model.RecordingStatus;
import com.howtosaymap.repository.PhraseRepository;
import com.howtosaymap.repository.RecordingRepository;
import com.howtosaymap.storage.AudioStorageService;
import java.time.Instant;
import java.util.List;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.dao.DuplicateKeyException;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.springframework.data.geo.Box;
import org.springframework.data.geo.Point;
import org.springframework.data.mongodb.core.geo.GeoJsonPoint;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RecordingService {

    private final RecordingRepository recordingRepository;
    private final PhraseRepository phraseRepository;
    private final AudioStorageService audioStorageService;

    private final MongoTemplate db;
    private final AtlasCatalog catalog;

    public RecordingService(
        MongoTemplate db, AtlasCatalog catalog,
        RecordingRepository recordingRepository,
        PhraseRepository phraseRepository,
        AudioStorageService audioStorageService
    ) {
        this.db = db;
        this.catalog = catalog;
        this.recordingRepository = recordingRepository;
        this.phraseRepository = phraseRepository;
        this.audioStorageService = audioStorageService;
    }

    public List<RecordingResponse> getApprovedRecordings(String phraseKey, String bbox) {
        List<Recording> items;
        if (bbox != null && !bbox.isBlank()) {
            Box box = parseBbox(bbox);
            items = recordingRepository.findByPhraseKeyAndStatusAndLocationWithinOrderByCreatedAtDesc(
                phraseKey,
                RecordingStatus.approved,
                box
            );
        } else {
            items = recordingRepository.findByPhraseKeyAndStatusOrderByCreatedAtDesc(
                phraseKey,
                RecordingStatus.approved
            );
        }
        return items.stream().filter(row -> row.getAudioKey() != null)
            .filter(row -> catalog.matches(row.getPhraseKey(),row.getLanguage(),row.getPhraseText()))
            .map(RecordingResponse::from).toList();
    }

    public RecordingResponse createRecording(CreateRecordingRequest req, MultipartFile audioFile) {
        if (phraseRepository.findById(req.getPhraseKey().trim()).filter(p -> p.isActive()).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown phraseKey: " + req.getPhraseKey());
        }

        String language = catalog.language(req.getLanguage());
        if (!catalog.matches(req.getPhraseKey().trim(),language,req.getPhraseText())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Перевірте мову та відповідність тексту вибраній фразі");
        }
        String hash = hash(req.getOwnershipKey());
        var previous = recordingRepository.findByOwnerHash(hash);
        if (previous.isPresent()) return RecordingResponse.from(previous.get());
        AudioStorageService.StoredAudio stored = audioStorageService.store(audioFile);

        Recording recording = new Recording();
        recording.setPhraseKey(req.getPhraseKey().trim());
        recording.setPhraseText(req.getPhraseText().trim());
        recording.setPhonetic(trimOrNull(req.getPhonetic()));
        recording.setScope(req.getScope());
        recording.setCity(catalog.place(req.getCity()).uk());
        recording.setCountry(req.getCountry().trim());
        // MongoDB GeoJSON Point expects [longitude, latitude]
        recording.setLocation(new GeoJsonPoint(approximate(req.getLng()), approximate(req.getLat())));
        recording.setLanguage(language);
        recording.setDialect(trimOrNull(req.getDialect()));
        recording.setAudioKey(stored.audioKey());
        recording.setMimeType(stored.mimeType());
        recording.setDurationMs(stored.durationMs());
        recording.setOwnerHash(hash);
        recording.setConsentAt(Instant.now());
        recording.setSpeakerName(trimOrNull(req.getSpeakerName()));
        // Always enforce pending on the server
        recording.setStatus(RecordingStatus.pending);
        recording.setCreatedAt(Instant.now());

        try {
            return RecordingResponse.from(recordingRepository.insert(recording));
        } catch (DuplicateKeyException ex) {
            audioStorageService.delete(stored.audioKey());
            return RecordingResponse.from(recordingRepository.findByOwnerHash(hash).orElseThrow(() -> ex));
        } catch (RuntimeException ex) {
            var existing = recordingRepository.findByOwnerHash(hash);
            if (existing.isEmpty() || !stored.audioKey().equals(existing.get().getAudioKey())) {
                audioStorageService.delete(stored.audioKey());
            }
            if (existing.isPresent()) return RecordingResponse.from(existing.get());
            throw ex;
        }
    }

    private static double approximate(double coordinate) {
        return Math.round(coordinate * 100) / 100.0;
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public RecordingResponse modify(String id, Update changes) {
        var updated = db.findAndModify(Query.query(Criteria.where("_id").is(id).and("cleanupKey").exists(false)), changes,
            FindAndModifyOptions.options().returnNew(true), Recording.class);
        if (updated == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return RecordingResponse.from(updated);
    }

    public RecordingResponse updateStatus(String id, RecordingStatus status) {
        if (status == RecordingStatus.approved) {
            var row = recordingRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
            if (!catalog.matches(row.getPhraseKey(),row.getLanguage(),row.getPhraseText())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Перевірте текст і мову");
            }
        }
        return modify(id, new Update().set("status", status).set("reported", false));
    }

    public void remove(String id, String ownerKey) {
        var criteria = Criteria.where("_id").is(id);
        if (ownerKey != null) criteria.and("ownerHash").is(hash(ownerKey));
        // One atomic transition revokes playback and queues durable, idempotent cleanup.
        criteria.and("audioKey").ne(null);
        var before = db.findAndModify(Query.query(criteria), new Update()
            .rename("audioKey", "cleanupKey").set("reported", false)
            .set("status", RecordingStatus.rejected), Recording.class);
        if (before == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        finishDeletion(before.getAudioKey());
    }

    private void finishDeletion(String key) {
        try {
            audioStorageService.delete(key);
            db.remove(Query.query(Criteria.where("cleanupKey").is(key)), Recording.class);
        } catch (RuntimeException ex) {
            org.slf4j.LoggerFactory.getLogger(RecordingService.class)
                .warn("Deferred audio cleanup will be retried: {}", ex.getClass().getSimpleName());
        }
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60000)
    public void retryDeletion() {
        var query = Query.query(Criteria.where("cleanupKey").ne(null));
        query.fields().include("cleanupKey");
        for (var job : db.find(query, org.bson.Document.class, "recordings")) {
            finishDeletion(job.getString("cleanupKey"));
        }
    }

    public RecordingResponse recover(String key) {
        return recordingRepository.findByOwnerHash(hash(key))
            .filter(r -> r.getAudioKey() != null)
            .map(RecordingResponse::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public void report(String id) {
        if (id.startsWith("atlas-")) {
            var archive = Query.query(Criteria.where("id").is(id).and("status").is("approved"));
            if (db.updateFirst(archive, new Update().set("reported", true), "archive").getMatchedCount() == 0)
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            return;
        }
        var query = Query.query(Criteria.where("_id").is(id).and("status").is(RecordingStatus.approved));
        if (db.updateFirst(query, new Update().set("reported", true), Recording.class).getMatchedCount() == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    public List<RecordingResponse> getPendingRecordings() {
        return recordingRepository.findByStatusOrderByCreatedAtDesc(RecordingStatus.pending)
            .stream()
            .map(RecordingResponse::from)
            .toList();
    }

    private static Box parseBbox(String bbox) {
        String[] parts = bbox.split(",");
        if (parts.length != 4) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "bbox must be minLng,minLat,maxLng,maxLat"
            );
        }
        try {
            double minLng = Double.parseDouble(parts[0].trim());
            double minLat = Double.parseDouble(parts[1].trim());
            double maxLng = Double.parseDouble(parts[2].trim());
            double maxLat = Double.parseDouble(parts[3].trim());
            return new Box(new Point(minLng, minLat), new Point(maxLng, maxLat));
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid bbox coordinates");
        }
    }

    private static String trimOrNull(String val) {
        if (val == null) return null;
        String trimmed = val.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
