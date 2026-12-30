package com.howtosaymap.storage;

import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

public interface AudioStorageService {

    StoredAudio store(MultipartFile file);

    void delete(String key);

    Resource load(String audioKey);

    String resolveMimeType(String audioKey);

    record StoredAudio(String audioKey, String mimeType, int durationMs) {
    }
}
