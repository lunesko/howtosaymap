package com.howtosaymap.controller;

import com.howtosaymap.dto.CreateRecordingRequest;
import com.howtosaymap.dto.RecordingResponse;
import com.howtosaymap.service.RecordingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/recordings")
public class RecordingController {

    private final RecordingService recordingService;

    public RecordingController(RecordingService recordingService) {
        this.recordingService = recordingService;
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/{id}")
    public void remove(@org.springframework.web.bind.annotation.PathVariable String id,
        @org.springframework.web.bind.annotation.RequestHeader("X-Owner-Key") String key) {
        recordingService.remove(id, key);
    }

    @PostMapping("/{id}/report")
    public void report(@org.springframework.web.bind.annotation.PathVariable String id) {
        recordingService.report(id);
    }

    @GetMapping("/mine")
    public RecordingResponse recover(@org.springframework.web.bind.annotation.RequestHeader("X-Owner-Key") String key) {
        return recordingService.recover(key);
    }

    @GetMapping
    public List<RecordingResponse> getApprovedRecordings(
        @RequestParam String phraseKey,
        @RequestParam(required = false) String bbox
    ) {
        return recordingService.getApprovedRecordings(phraseKey, bbox);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public RecordingResponse createRecording(
        @Valid @ModelAttribute CreateRecordingRequest request,
        @RequestPart("audio") MultipartFile audio
    ) {
        return recordingService.createRecording(request, audio);
    }
}
