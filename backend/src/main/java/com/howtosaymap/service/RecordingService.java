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

    public RecordingService(
        RecordingRepository recordingRepository,
        PhraseRepository phraseRepository,
        AudioStorageService audioStorageService
    ) {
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
        return items.stream().map(RecordingResponse::from).toList();
    }

    public RecordingResponse createRecording(CreateRecordingRequest req, MultipartFile audioFile) {
        if (!phraseRepository.existsById(req.getPhraseKey().trim())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown phraseKey: " + req.getPhraseKey());
        }

        AudioStorageService.StoredAudio stored = audioStorageService.store(audioFile);

        Recording recording = new Recording();
        recording.setPhraseKey(req.getPhraseKey().trim());
        recording.setPhraseText(req.getPhraseText().trim());
        recording.setPhonetic(trimOrNull(req.getPhonetic()));
        recording.setCity(req.getCity().trim());
        recording.setCountry(req.getCountry().trim());
        // MongoDB GeoJSON Point expects [longitude, latitude]
        recording.setLocation(new GeoJsonPoint(req.getLng(), req.getLat()));
        recording.setLanguage(req.getLanguage().trim());
        recording.setDialect(trimOrNull(req.getDialect()));
        recording.setAudioKey(stored.audioKey());
        recording.setMimeType(stored.mimeType());
        recording.setDurationMs(req.getDurationMs());
        recording.setSpeakerName(trimOrNull(req.getSpeakerName()));
        // Always enforce pending on the server
        recording.setStatus(RecordingStatus.pending);
        recording.setCreatedAt(Instant.now());

        Recording saved = recordingRepository.save(recording);
        return RecordingResponse.from(saved);
    }

    public RecordingResponse updateStatus(String id, RecordingStatus status) {
        Recording recording = recordingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Recording not found"));
        recording.setStatus(status);
        return RecordingResponse.from(recordingRepository.save(recording));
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
