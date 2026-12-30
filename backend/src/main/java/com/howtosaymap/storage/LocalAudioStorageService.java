package com.howtosaymap.storage;

import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class LocalAudioStorageService implements AudioStorageService {

    private static final long MAX_FILE_SIZE_BYTES = 1_048_576L; // 1 MB
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
        "audio/mpeg",
        "audio/wav"
    );
    private static final Map<String, String> EXT_BY_MIME = Map.of(
        "audio/webm", "webm",
        "audio/mp4", "mp4",
        "audio/ogg", "ogg",
        "audio/mpeg", "mp3",
        "audio/wav", "wav"
    );

    private final Path rootDir;

    public LocalAudioStorageService(@Value("${app.storage.upload-dir:./uploads}") String uploadDir) {
        this.rootDir = Paths.get(uploadDir).toAbsolutePath().normalize();
    }

    @PostConstruct
    public void init() {
        try {
            Files.createDirectories(rootDir.resolve("incoming"));
        } catch (IOException ex) {
            throw new IllegalStateException("Could not initialize upload directory: " + rootDir, ex);
        }
    }

    @Override
    public StoredAudio store(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Audio file is required");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Audio file exceeds 1 MB limit");
        }

        String baseMime = normalizeMime(file.getContentType());
        if (!ALLOWED_MIME_TYPES.contains(baseMime)) {
            throw new ResponseStatusException(
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                "Unsupported audio format: " + baseMime
            );
        }

        String ext = EXT_BY_MIME.getOrDefault(baseMime, "webm");
        String filename = UUID.randomUUID() + "." + ext;
        String audioKey = "incoming/" + filename;
        Path target = rootDir.resolve(audioKey).normalize();

        if (!target.startsWith(rootDir)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid storage path");
        }

        try (InputStream in = file.getInputStream()) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store audio file", ex);
        }

        return new StoredAudio(audioKey, baseMime);
    }

    @Override
    public Resource load(String audioKey) {
        String sanitized = sanitizeKey(audioKey);
        Path target = rootDir.resolve(sanitized).normalize();
        if (!target.startsWith(rootDir) || !Files.exists(target)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Audio file not found");
        }

        try {
            Resource resource = new UrlResource(target.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Audio file not readable");
            }
            return resource;
        } catch (MalformedURLException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invalid audio path", ex);
        }
    }

    @Override
    public String resolveMimeType(String audioKey) {
        String lower = audioKey.toLowerCase();
        if (lower.endsWith(".mp4")) return "audio/mp4";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        return "audio/webm";
    }

    private static String normalizeMime(String rawMime) {
        if (rawMime == null || rawMime.isBlank()) {
            return "audio/webm";
        }
        int semi = rawMime.indexOf(';');
        String base = (semi >= 0 ? rawMime.substring(0, semi) : rawMime).trim().toLowerCase();
        if ("audio/x-wav".equals(base)) return "audio/wav";
        if ("audio/x-m4a".equals(base) || "audio/m4a".equals(base)) return "audio/mp4";
        return base;
    }

    private static String sanitizeKey(String audioKey) {
        if (audioKey == null || audioKey.isBlank() || audioKey.contains("..")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid audio key");
        }
        return audioKey.startsWith("incoming/") ? audioKey : "incoming/" + audioKey;
    }
}
