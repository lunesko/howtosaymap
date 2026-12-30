package com.howtosaymap.config;

import com.howtosaymap.model.Phrase;
import com.howtosaymap.model.Recording;
import com.howtosaymap.model.RecordingStatus;
import com.howtosaymap.repository.PhraseRepository;
import com.howtosaymap.repository.RecordingRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.geo.GeoJsonPoint;
import org.springframework.data.mongodb.core.index.GeoSpatialIndexType;
import org.springframework.data.mongodb.core.index.GeospatialIndex;
import org.springframework.data.mongodb.core.index.Index;

@Configuration
public class MongoIndexAndSeedConfig {

    @Bean
    CommandLineRunner initMongo(
        MongoTemplate mongoTemplate,
        PhraseRepository phraseRepository,
        RecordingRepository recordingRepository
    ) {
        return args -> {
            // Ensure required MongoDB indexes exist
            mongoTemplate.indexOps(Recording.class)
                .ensureIndex(new Index().on("phraseKey", Sort.Direction.ASC).on("status", Sort.Direction.ASC));
            mongoTemplate.indexOps(Recording.class)
                .ensureIndex(new GeospatialIndex("location").typed(GeoSpatialIndexType.GEO_2DSPHERE));

            // Seed starter phrases if empty
            if (phraseRepository.count() == 0) {
                phraseRepository.saveAll(List.of(
                    new Phrase("good_morning", "Доброго ранку", "Good morning", 1, true),
                    new Phrase("thank_you", "Дякую", "Thank you", 2, true),
                    new Phrase("goodbye", "Бувай", "Goodbye", 3, true),
                    new Phrase("how_much", "Скільки це коштує?", "How much is it?", 4, true),
                    new Phrase("excuse_me", "Перепрошую", "Excuse me", 5, true)
                ));
            }

            // Seed initial approved demo recordings if empty
            if (recordingRepository.count() == 0) {
                recordingRepository.saveAll(List.of(
                    demo("good_morning", "Good morning", "/ɡʊd ˈmɔːnɪŋ/", "Лондон", "Велика Британія", -0.1276, 51.5072, "en-GB", "Англійська · британська вимова", "Oliver"),
                    demo("good_morning", "Good morning", "/ɡʊd ˈmɔːrnɪŋ/", "Нью-Йорк", "США", -74.0060, 40.7128, "en-US", "Англійська · американський ритм", "Maya"),
                    demo("good_morning", "Доброго ранку", "/ˈdɔbrɔɦɔ ˈrɑnku/", "Київ", "Україна", 30.5234, 50.4501, "uk-UA", "Українська · наддніпрянська норма", "Олена"),
                    demo("good_morning", "Добренький ранок", "/ˈdɔbrɛnʲkɪj ˈrɑnɔk/", "Львів", "Україна", 24.0297, 49.8397, "uk-UA", "Українська · галицька інтонація", "Тарас"),
                    demo("good_morning", "Добрий раночок", "/ˈdɔbrɪj rɑˈnɔtʃɔk/", "Ужгород", "Україна", 22.2879, 48.6208, "uk-UA", "Українська · закарпатський говір", "Іван"),
                    demo("thank_you", "Thank you", "/ˈθæŋk juː/", "Лондон", "Велика Британія", -0.1276, 51.5072, "en-GB", "Англійська · британська вимова", "Oliver"),
                    demo("thank_you", "Дякую", "/ˈdʲɑkuju/", "Київ", "Україна", 30.5234, 50.4501, "uk-UA", "Українська · стандартна", "Олена"),
                    demo("thank_you", "Файно дякую", "/ˈfɑjnɔ ˈdʲɑkuju/", "Львів", "Україна", 24.0297, 49.8397, "uk-UA", "Українська · галицький варіант", "Тарас"),
                    demo("goodbye", "Бувай", "/buˈvɑj/", "Київ", "Україна", 30.5234, 50.4501, "uk-UA", "Українська · стандартна", "Олена"),
                    demo("goodbye", "Па-па!", "/pɑˈpɑ/", "Ужгород", "Україна", 22.2879, 48.6208, "uk-UA", "Українська · закарпатський говір", "Іван"),
                    demo("how_much", "Скільки це коштує?", "/ˈskʲilʲkɪ t͡sɛ ˈkɔʃtujɛ/", "Київ", "Україна", 30.5234, 50.4501, "uk-UA", "Українська · стандартна", "Олена"),
                    demo("excuse_me", "Excusez-moi", "/ɛkskyze mwa/", "Париж", "Франція", 2.3522, 48.8566, "fr-FR", "Французька · паризька вимова", "Camille")
                ));
            }
        };
    }

    private static Recording demo(
        String phraseKey,
        String phraseText,
        String phonetic,
        String city,
        String country,
        double lng,
        double lat,
        String language,
        String dialect,
        String speakerName
    ) {
        Recording r = new Recording();
        r.setPhraseKey(phraseKey);
        r.setPhraseText(phraseText);
        r.setPhonetic(phonetic);
        r.setCity(city);
        r.setCountry(country);
        r.setLocation(new GeoJsonPoint(lng, lat));
        r.setLanguage(language);
        r.setDialect(dialect);
        r.setSpeakerName(speakerName);
        r.setStatus(RecordingStatus.approved);
        r.setCreatedAt(Instant.now());
        return r;
    }
}
