package com.howtosaymap.dto;

import com.howtosaymap.model.Recording;
import com.howtosaymap.model.RecordingStatus;
import java.time.Instant;

public record RecordingResponse(
    String id,
    String phraseKey,
    String phraseText,
    String phonetic,
    Recording.Scope scope,
    String city,
    String country,
    double lat,
    double lng,
    String language,
    String dialect,
    String audioUrl,
    String mimeType,
    Integer durationMs,
    String speakerName,
    RecordingStatus status,
    Instant createdAt
) {
    public static RecordingResponse from(Recording rec) {
        double lng = rec.getLocation() != null ? rec.getLocation().getX() : 0.0;
        double lat = rec.getLocation() != null ? rec.getLocation().getY() : 0.0;
        String audioUrl = buildAudioUrl(rec.getAudioKey());

        return new RecordingResponse(
            rec.getId(),
            rec.getPhraseKey(),
            rec.getPhraseText(),
            rec.getPhonetic(),
            rec.getScope(),
            rec.getCity(),
            rec.getCountry(),
            lat,
            lng,
            rec.getLanguage(),
            rec.getDialect(),
            audioUrl,
            rec.getMimeType(),
            rec.getDurationMs(),
            rec.getSpeakerName(),
            rec.getStatus(),
            rec.getCreatedAt()
        );
    }

    private static String buildAudioUrl(String audioKey) {
        if (audioKey == null || audioKey.isBlank()) {
            return null;
        }
        String filename = audioKey.startsWith("incoming/")
            ? audioKey.substring("incoming/".length())
            : audioKey;
        return "/api/audio/" + filename;
    }
}
