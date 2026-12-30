package com.howtosaymap.controller;

import com.howtosaymap.dto.RecordingResponse;
import com.howtosaymap.dto.UpdateStatusRequest;
import com.howtosaymap.service.RecordingService;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/recordings")
public class AdminController {

    private final RecordingService recordingService;
    private final String adminToken;

    public AdminController(
        RecordingService recordingService,
        @Value("${app.admin.token}") String adminToken
    ) {
        this.recordingService = recordingService;
        this.adminToken = adminToken;
    }

    @GetMapping("/pending")
    public List<RecordingResponse> listPending(
        @RequestHeader(value = "X-Admin-Token", required = false) String token
    ) {
        verifyToken(token);
        return recordingService.getPendingRecordings();
    }

    @PatchMapping("/{id}")
    public RecordingResponse updateStatus(
        @PathVariable String id,
        @RequestHeader(value = "X-Admin-Token", required = false) String token,
        @Valid @RequestBody UpdateStatusRequest request
    ) {
        verifyToken(token);
        return recordingService.updateStatus(id, request.status());
    }

    private void verifyToken(String provided) {
        if (provided == null || !MessageDigest.isEqual(
            provided.getBytes(StandardCharsets.UTF_8),
            adminToken.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid admin token");
        }
    }
}
