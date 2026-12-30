package com.howtosaymap.controller;

import com.howtosaymap.storage.AudioStorageService;
import java.util.concurrent.TimeUnit;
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

    public AudioController(AudioStorageService audioStorageService) {
        this.audioStorageService = audioStorageService;
    }

    @GetMapping("/{filename}")
    public ResponseEntity<Resource> serveAudio(@PathVariable String filename) {
        Resource resource = audioStorageService.load(filename);
        String mimeType = audioStorageService.resolveMimeType(filename);

        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(mimeType))
            .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic().immutable())
            .header("Accept-Ranges", "bytes")
            .body(resource);
    }
}
