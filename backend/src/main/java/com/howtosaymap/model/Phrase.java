package com.howtosaymap.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "phrases")
public class Phrase {

    @Id
    private String id;
    private String labelUk;
    private String labelEn;
    private int sortOrder;
    private boolean isActive = true;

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
}
