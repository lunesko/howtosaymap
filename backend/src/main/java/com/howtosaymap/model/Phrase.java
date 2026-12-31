package com.howtosaymap.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "phrases")
public class Phrase {

    @Id
    private String id;
    private java.util.Map<String,String> words = new java.util.LinkedHashMap<>();
    private java.util.List<String> aliases = java.util.List.of();

    public java.util.Map<String,String> getWords() {
        var labels = new java.util.LinkedHashMap<>(words);
        labels.put("uk",labelUk);
        labels.put("en",labelEn);
        return labels;
    }
    public java.util.List<String> getAliases() { return aliases; }

    public void setAliases(java.util.List<String> values) { aliases = values; }
    private String labelUk;
    private String labelEn;
    private int sortOrder;
    private boolean isActive = true;
    @Transient
    private int voiceCount;

    public Phrase() {
    }

    public Phrase(String id, String labelUk, String labelEn, int sortOrder, boolean isActive) {
        this.id = id;
        this.labelUk = labelUk;
        this.labelEn = labelEn;
        this.sortOrder = sortOrder;
        this.isActive = isActive;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getLabelUk() {
        return labelUk;
    }

    public void setLabelUk(String labelUk) {
        this.labelUk = labelUk;
    }

    public String getLabelEn() {
        return labelEn;
    }

    public void setLabelEn(String labelEn) {
        this.labelEn = labelEn;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public boolean isActive() {
        return isActive;
    }

    public void setActive(boolean active) {
        isActive = active;
    }

    public int getVoiceCount() {
        return voiceCount;
    }

    public void setVoiceCount(int voiceCount) {
        this.voiceCount = voiceCount;
    }
}
