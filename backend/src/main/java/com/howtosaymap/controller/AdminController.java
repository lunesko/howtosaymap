package com.howtosaymap.controller;

import com.howtosaymap.dto.RecordingResponse;
import com.howtosaymap.dto.UpdateStatusRequest;
import com.howtosaymap.service.RecordingService;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;
import com.howtosaymap.model.*;
import com.howtosaymap.storage.AudioStorageService;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.http.ResponseEntity;
import org.springframework.core.io.Resource;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/recordings")
public class AdminController {

    private final RecordingService recordingService;
    private final com.howtosaymap.service.ArchiveImports imports;
    private final String adminToken;

    private final com.howtosaymap.service.AtlasCatalog catalog;
    private final MongoTemplate db;
    private final AudioStorageService audio;

    public AdminController(
        MongoTemplate db, AudioStorageService audio, com.howtosaymap.service.AtlasCatalog catalog,
        RecordingService recordingService, com.howtosaymap.service.ArchiveImports imports,
        @Value("${app.admin.token}") String adminToken
    ) {
        if (adminToken == null || adminToken.trim().length() < 32)
            throw new IllegalStateException("Set a strong ADMIN_TOKEN of at least 32 characters");
        this.db = db;
        this.imports = imports;
        this.catalog = catalog;
        this.audio = audio;
        this.recordingService = recordingService;
        this.adminToken = adminToken;
    }

    @GetMapping("/pending")
    public List<RecordingResponse> listPending(
        @RequestHeader(value = "X-Admin-Token", required = false) String token
    ) {
        verifyToken(token);
        return recordingService.getPendingRecordings();
    }

    @PatchMapping("/{id}")
    public RecordingResponse updateStatus(
        @PathVariable String id,
        @RequestHeader(value = "X-Admin-Token", required = false) String token,
        @Valid @RequestBody UpdateStatusRequest request
    ) {
        verifyToken(token);
        return recordingService.updateStatus(id, request.status());
    }

    @GetMapping
    public Map<String,Object> queue(@RequestHeader("X-Admin-Token") String token,
            @RequestParam(defaultValue="pending") String filter,
            @RequestParam(defaultValue="0") int page) {
        verifyToken(token);
        var counts = new java.util.LinkedHashMap<String,Long>();
        var archive = Query.query(Criteria.where("reported").is(true));
        counts.put("archive", db.count(archive, "archive"));
        Criteria selected = null;
        for (RecordingStatus status : RecordingStatus.values()) {
            var criteria = Criteria.where("status").is(status).and("audioKey").ne(null);
            counts.put(status.name(), db.count(Query.query(criteria), Recording.class));
            if (status.name().equals(filter)) selected = criteria;
        }
        var reported = Criteria.where("reported").is(true);
        counts.put("reported", db.count(Query.query(reported), Recording.class));
        if ("reported".equals(filter)) selected = reported;
        if (filter.equals("archive") && page >= 0) {
            archive.fields().exclude("importAudio");
            archive.with(Sort.by("id")).skip(20L * page).limit(20);
            return Map.of("counts", counts, "rows", db.find(archive, org.bson.Document.class, "archive"));
        }
        if (selected == null || page < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var query = Query.query(selected).with(Sort.by(Sort.Direction.DESC,"createdAt","_id"))
            .skip(20L * page).limit(20);
        var rows = db.find(query, Recording.class).stream().map(RecordingResponse::from).toList();
        return Map.of("counts", counts, "rows", rows);
    }

    @DeleteMapping("/archive/{id}/report")
    public void resolveArchive(@RequestHeader("X-Admin-Token") String token, @PathVariable String id) {
        verifyToken(token);
        db.updateFirst(Query.query(Criteria.where("id").is(id)),new Update().unset("reported"),"archive");
    }

    @GetMapping("/{id}/audio")
    public ResponseEntity<Resource> preview(@RequestHeader("X-Admin-Token") String token,
            @PathVariable String id) {
        verifyToken(token);
        var row = db.findById(id, Recording.class);
        if (row == null || row.getAudioKey() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return ResponseEntity.ok().header("Cache-Control","no-store")
            .header("Content-Type", audio.resolveMimeType(row.getAudioKey())).body(audio.load(row.getAudioKey()));
    }

    @DeleteMapping("/{id}")
    public void delete(@RequestHeader("X-Admin-Token") String token, @PathVariable String id) {
        verifyToken(token);
        recordingService.remove(id, null);
    }

    public record Metadata(Recording.Scope scope, @NotBlank @Size(max=80) String phraseText,
        @NotBlank @Size(max=60) String city, @NotBlank @Size(max=60) String country,
        @NotBlank @Size(max=20) String language, @Size(max=80) String dialect,
        @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
        @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng) {}

    @PutMapping("/{id}/metadata")
    public RecordingResponse edit(@RequestHeader("X-Admin-Token") String token, @PathVariable String id,
            @Valid @RequestBody Metadata value) {
        verifyToken(token);
        var point = new org.springframework.data.mongodb.core.geo.GeoJsonPoint(
            Math.round(value.lng()*100)/100.0, Math.round(value.lat()*100)/100.0);
        var changes = new Update();
        if (value.scope() != null) changes.set("scope",value.scope());
        return recordingService.modify(id, changes.set("phraseText",value.phraseText().trim())
            .set("city",catalog.place(value.city()).uk()).set("country",value.country().trim())
            .set("language",catalog.language(value.language())).set("dialect",value.dialect()).set("location",point));
    }

    public record Term(@NotBlank @Pattern(regexp="[a-z0-9_-]{1,64}") String id,
        @NotBlank @Size(max=80) String uk, @NotBlank @Size(max=80) String en) {}

    @PutMapping("/dictionary")
    public void term(@RequestHeader("X-Admin-Token") String token, @Valid @RequestBody Term term) {
        verifyToken(token);
        db.upsert(Query.query(Criteria.where("_id").is(term.id())),
            new Update().set("labelUk",term.uk()).set("labelEn",term.en())
                .setOnInsert("sortOrder",100).setOnInsert("isActive",true), Phrase.class);
    }

    @GetMapping("/imports")
    public Map<String,Object> imports(@RequestHeader(value="X-Admin-Token",required=false) String token,
            @RequestParam String status,@RequestParam(defaultValue="0") int page) {
        verifyToken(token);
        return imports.list(status,page);
    }

    @PutMapping("/imports/search")
    public Map<String,Integer> search(@RequestHeader(value="X-Admin-Token",required=false) String token,
            @RequestParam String provider,@RequestParam String key,@RequestParam String lang){
        verifyToken(token);
        return Map.of("added",imports.discover(provider,key,lang));
    }

    @PutMapping("/imports/{id}/prepare")
    public void prepare(@RequestHeader(value="X-Admin-Token",required=false) String token,@PathVariable String id){
        verifyToken(token);
        imports.prepare(id);
    }

    @GetMapping(value="/imports/{id}/audio",produces="audio/wav")
    public byte[] importedPreview(@RequestHeader(value="X-Admin-Token",required=false) String token,@PathVariable String id){
        verifyToken(token);
        return imports.audio(id,true);
    }

    @PutMapping("/imports/{id}/review")
    public void review(@RequestHeader(value="X-Admin-Token",required=false) String token,@PathVariable String id,
            @RequestParam String decision,@RequestParam(defaultValue="false") boolean confirmed){
        verifyToken(token);
        imports.review(id,decision,confirmed);
    }

    private void verifyToken(String provided) {
        if (provided == null || !MessageDigest.isEqual(
            provided.getBytes(StandardCharsets.UTF_8),
            adminToken.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid admin token");
        }
    }
}
