package com.howtosaymap.controller;

import com.howtosaymap.model.Phrase;
import com.howtosaymap.repository.PhraseRepository;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/phrases")
public class PhraseController {

    private final PhraseRepository phraseRepository;

    private final com.howtosaymap.service.PhraseDetails details;

    public PhraseController(PhraseRepository phraseRepository, com.howtosaymap.service.PhraseDetails details) {
        this.details = details;
        this.phraseRepository = phraseRepository;
    }

    @GetMapping("/{key}/details")
    public com.howtosaymap.service.PhraseDetails.Details details(
            @org.springframework.web.bind.annotation.PathVariable String key) {
        return details.get(phraseRepository.findById(key).filter(Phrase::isActive)
            .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.NOT_FOUND)));
    }

    @GetMapping
    public List<Phrase> listActivePhrases() {
        return details.searchable(phraseRepository.findByIsActiveTrueOrderBySortOrderAsc());
    }
}
