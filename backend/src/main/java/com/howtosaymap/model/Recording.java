package com.howtosaymap.model;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.geo.GeoJsonPoint;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.GeoSpatialIndexType;
import org.springframework.data.mongodb.core.index.GeoSpatialIndexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "recordings")
@CompoundIndex(name = "idx_phrase_status", def = "{'phraseKey': 1, 'status': 1}")
public class Recording {

    @Id
    private String id;
    private String phraseKey;
    private String phraseText;
    private String phonetic;
    public enum Scope { city, region, country, area }
    private Scope scope = Scope.city;
    public Scope getScope() { return scope == null ? Scope.city : scope; }
    public void setScope(Scope value) { scope = value; }
    private String city;
    private String country;

    @GeoSpatialIndexed(type = GeoSpatialIndexType.GEO_2DSPHERE)
    private GeoJsonPoint location;

    private String language;
    private String dialect;
    private String audioKey;
    private String ownerHash;
    private Instant consentAt;
    private boolean reported;

    public String getOwnerHash() { return ownerHash; }
    public void setOwnerHash(String value) { ownerHash = value; }
    public Instant getConsentAt() { return consentAt; }
    public void setConsentAt(Instant value) { consentAt = value; }
    public boolean isReported() { return reported; }
    public void setReported(boolean value) { reported = value; }
    private String mimeType;
    private Integer durationMs;
    private String speakerName;
    private RecordingStatus status = RecordingStatus.pending;
    private Instant createdAt = Instant.now();

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getPhraseKey() {
        return phraseKey;
    }

    public void setPhraseKey(String phraseKey) {
        this.phraseKey = phraseKey;
    }

    public String getPhraseText() {
        return phraseText;
    }

    public void setPhraseText(String phraseText) {
        this.phraseText = phraseText;
    }

    public String getPhonetic() {
        return phonetic;
    }

    public void setPhonetic(String phonetic) {
        this.phonetic = phonetic;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getCountry() {
        return country;
    }

    public void setCountry(String country) {
        this.country = country;
    }

    public GeoJsonPoint getLocation() {
        return location;
    }

    public void setLocation(GeoJsonPoint location) {
        this.location = location;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getDialect() {
        return dialect;
    }

    public void setDialect(String dialect) {
        this.dialect = dialect;
    }

    public String getAudioKey() {
        return audioKey;
    }

    public void setAudioKey(String audioKey) {
        this.audioKey = audioKey;
    }

    public String getMimeType() {
        return mimeType;
    }

    public void setMimeType(String mimeType) {
        this.mimeType = mimeType;
    }

    public Integer getDurationMs() {
        return durationMs;
    }

    public void setDurationMs(Integer durationMs) {
        this.durationMs = durationMs;
    }

    public String getSpeakerName() {
        return speakerName;
    }

    public void setSpeakerName(String speakerName) {
        this.speakerName = speakerName;
    }

    public RecordingStatus getStatus() {
        return status;
    }

    public void setStatus(RecordingStatus status) {
        this.status = status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
