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

    public PhraseController(PhraseRepository phraseRepository) {
        this.phraseRepository = phraseRepository;
    }

    @GetMapping
    public List<Phrase> listActivePhrases() {
        return phraseRepository.findByIsActiveTrueOrderBySortOrderAsc();
    }
}
