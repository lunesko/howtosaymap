package com.howtosaymap.controller;

import com.howtosaymap.storage.AudioStorageService;
import com.howtosaymap.repository.RecordingRepository;
import com.howtosaymap.model.RecordingStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/audio")
public class AudioController {

    private final AudioStorageService audioStorageService;

    private final RecordingRepository recordings;

    public AudioController(AudioStorageService audioStorageService, RecordingRepository recordings) {
        this.recordings = recordings;
        this.audioStorageService = audioStorageService;
    }

    @GetMapping("/{filename}")
    public ResponseEntity<Resource> serveAudio(@PathVariable String filename) {
        if (!recordings.existsByAudioKeyAndStatus("incoming/" + filename, RecordingStatus.approved)
            && !recordings.existsByAudioKeyAndStatus(filename, RecordingStatus.approved)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        Resource resource = audioStorageService.load(filename);
        String mimeType = audioStorageService.resolveMimeType(filename);

        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(mimeType))
            .cacheControl(CacheControl.noStore())
            .header("Accept-Ranges", "bytes")
            .body(resource);
    }
}
