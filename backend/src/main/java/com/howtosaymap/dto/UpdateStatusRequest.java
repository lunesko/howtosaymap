package com.howtosaymap.dto;

import com.howtosaymap.model.RecordingStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateStatusRequest(@NotNull RecordingStatus status) {
}
