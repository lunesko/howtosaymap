package com.howtosaymap.controller;

import com.howtosaymap.service.ArchiveImports;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class ArchiveAudioController {
    private final ArchiveImports imports;
    public ArchiveAudioController(ArchiveImports imports){ this.imports=imports; }

    @GetMapping(value="/api/archive/{id}/audio",produces="audio/wav")
    public ResponseEntity<ByteArrayResource> play(@PathVariable String id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(new ByteArrayResource(imports.audio(id,false)));
    }
}
