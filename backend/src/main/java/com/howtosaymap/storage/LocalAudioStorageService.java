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

        String format = switch (baseMime) {
            case "audio/mp4" -> "mov";
            case "audio/webm" -> "matroska";
            default -> EXT_BY_MIME.get(baseMime);
        };
        String key = "incoming/" + UUID.randomUUID() + ".wav";
        Path target = rootDir.resolve(key);
        Path input = rootDir.resolve(UUID.randomUUID() + ".upload");
        boolean complete = false;
        Process process = null;
        try {
            file.transferTo(input);
            process = new ProcessBuilder("ffmpeg", "-nostdin", "-v", "error", "-xerror",
                "-protocol_whitelist", "file", "-f", format, "-i", input.toString(),
                "-map", "0:a:0", "-vn", "-map_metadata", "-1", "-ac", "1",
                "-ar", "16000", "-t", "10.3", "-c:a", "pcm_s16le", "-bitexact", target.toString())
                .redirectError(ProcessBuilder.Redirect.DISCARD).start();
            if (!process.waitFor(8, java.util.concurrent.TimeUnit.SECONDS) || process.exitValue() != 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid audio");
            }
            // Bit-exact PCM WAV has a 44-byte header and 32 bytes per millisecond.
            long bytes = Files.size(target) - 44;
            if (bytes < 300 * 32 || bytes > 10000 * 32) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Audio must last 0.3–10 seconds");
            }
            complete = true;
            return new StoredAudio(key, "audio/wav", (int) (bytes / 32));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Upload interrupted");
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Audio processing failed", ex);
        } finally {
            if (process != null && process.isAlive()) process.destroyForcibly();
            removeFile(input);
            if (!complete) removeFile(target);
        }
    }

    private void removeFile(Path path) {
        try {
            Files.deleteIfExists(path);
        } catch (IOException ex) {
            throw new IllegalStateException("Audio cleanup failed", ex);
        }
    }

    @Override
    public void delete(String key) {
        if (key != null) removeFile(rootDir.resolve(sanitizeKey(key)));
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
