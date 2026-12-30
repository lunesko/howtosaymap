package com.howtosaymap.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class CreateRecordingRequest {

    @NotBlank(message = "phraseKey is required")
    @Size(max = 64)
    private String phraseKey;

    @NotBlank(message = "phraseText is required")
    @Size(min = 1, max = 80)
    private String phraseText;

    @Size(max = 80)
    private String phonetic;

    @NotBlank(message = "city is required")
    @Size(min = 1, max = 60)
    private String city;
    private com.howtosaymap.model.Recording.Scope scope = com.howtosaymap.model.Recording.Scope.city;
    public com.howtosaymap.model.Recording.Scope getScope() { return scope; }
    public void setScope(com.howtosaymap.model.Recording.Scope value) { this.scope = value; }

    @NotBlank(message = "country is required")
    @Size(min = 1, max = 60)
    private String country;

    @NotNull(message = "lat is required")
    @DecimalMin("-90.0")
    @DecimalMax("90.0")
    private Double lat;

    @NotNull(message = "lng is required")
    @DecimalMin("-180.0")
    @DecimalMax("180.0")
    private Double lng;

    @NotBlank(message = "language is required")
    @Size(max = 20)
    private String language;

    @Size(max = 80)
    private String dialect;

    @jakarta.validation.constraints.AssertTrue
    private boolean consent;
    public boolean isConsent() { return consent; }
    public void setConsent(boolean consent) { this.consent = consent; }

    @NotBlank
    @jakarta.validation.constraints.Pattern(regexp = "[a-f0-9-]{36}")
    private String ownershipKey;
    public String getOwnershipKey() { return ownershipKey; }
    public void setOwnershipKey(String value) { ownershipKey = value; }

    @Min(200)
    @Max(10000)
    private Integer durationMs;

    @Size(max = 50)
    private String speakerName;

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

    public Double getLat() {
        return lat;
    }

    public void setLat(Double lat) {
        this.lat = lat;
    }

    public Double getLng() {
        return lng;
    }

    public void setLng(Double lng) {
        this.lng = lng;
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
}
