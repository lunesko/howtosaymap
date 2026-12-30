package com.howtosaymap.repository;

import com.howtosaymap.model.Phrase;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface PhraseRepository extends MongoRepository<Phrase, String> {

    List<Phrase> findByIsActiveTrueOrderBySortOrderAsc();
}
