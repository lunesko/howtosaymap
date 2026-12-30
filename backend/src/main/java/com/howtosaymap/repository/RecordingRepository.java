package com.howtosaymap.repository;

import com.howtosaymap.model.Recording;
import com.howtosaymap.model.RecordingStatus;
import java.util.List;
import org.springframework.data.geo.Box;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface RecordingRepository extends MongoRepository<Recording, String> {

    List<Recording> findByPhraseKeyAndStatusOrderByCreatedAtDesc(
        String phraseKey,
        RecordingStatus status
    );

    List<Recording> findByPhraseKeyAndStatusAndLocationWithinOrderByCreatedAtDesc(
        String phraseKey,
        RecordingStatus status,
        Box box
    );

    java.util.Optional<Recording> findByOwnerHash(String ownerHash);
    boolean existsByAudioKeyAndStatus(String key, RecordingStatus status);

    List<Recording> findByStatusOrderByCreatedAtDesc(RecordingStatus status);
}
