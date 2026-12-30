package com.howtosaymap.config;

import com.howtosaymap.model.Phrase;
import com.howtosaymap.model.Recording;
import java.util.List;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.GeoSpatialIndexType;
import org.springframework.data.mongodb.core.index.GeospatialIndex;
import org.springframework.data.mongodb.core.index.Index;

@Configuration
public class MongoIndexAndSeedConfig {

    @Bean
    CommandLineRunner initMongo(
        MongoTemplate mongoTemplate
    ) {
        return args -> {
            // Ensure required MongoDB indexes exist
            mongoTemplate.indexOps(Recording.class)
                .ensureIndex(new Index().on("phraseKey", Sort.Direction.ASC).on("status", Sort.Direction.ASC));
            mongoTemplate.indexOps(Recording.class)
                .ensureIndex(new GeospatialIndex("location").typed(GeoSpatialIndexType.GEO_2DSPHERE));

            mongoTemplate.indexOps(Recording.class)
                .ensureIndex(new Index().on("ownerHash", Sort.Direction.ASC).unique().sparse());
            mongoTemplate.indexOps(Recording.class)
                .ensureIndex(new Index().on("audioKey", Sort.Direction.ASC));

            // Insert missing phrases on existing databases without resetting edited labels or visibility.
            List<Phrase> phrases = List.of(
                new Phrase("hello", "Привіт", "Hello", 0, true),
                new Phrase("thank_you", "Дякую", "Thank you", 7, true),
                new Phrase("good_morning", "Доброго ранку", "Good morning", 8, true),
                new Phrase("please", "Будь ласка", "Please", 9, true),
                new Phrase("goodbye", "До побачення", "Goodbye", 10, true),
                new Phrase("yes", "Так", "Yes", 11, true),
                new Phrase("welcome", "Ласкаво просимо", "Welcome", 12, true),
                new Phrase("sorry", "Вибачте", "I’m sorry", 13, true),
                new Phrase("no", "Ні", "No", 14, true),
                new Phrase("water", "Вода", "Water", 15, true),
                new Phrase("coffee", "Кава", "Coffee", 16, true),
                new Phrase("good_night", "На добраніч", "Good night", 17, true),
                new Phrase("how_are_you", "Як справи?", "How are you?", 18, true),
                new Phrase("what_is_your_name", "Як тебе звати?", "What’s your name?", 19, true),
                new Phrase("see_you_tomorrow", "До завтра", "See you tomorrow", 20, true),
                new Phrase("nice_to_meet_you", "Приємно познайомитися", "Nice to meet you", 21, true),
                new Phrase("how_much", "Скільки це коштує?", "How much does this cost?", 22, true),
                new Phrase("where_is_the_station", "Де залізничний вокзал?", "Where is the train station?", 23, true),
                new Phrase("help", "Допоможіть!", "Help!", 24, true),
                new Phrase("see_you_soon", "До скорої зустрічі", "See you soon", 25, true),
                new Phrase("tea", "Чай", "Tea", 26, true),
                new Phrase("bread", "Хліб", "Bread", 27, true),
                new Phrase("good_luck", "Хай щастить!", "Good luck!", 28, true),
                new Phrase("i_dont_understand", "Я не розумію", "I don’t understand", 29, true),
                new Phrase("excuse_me", "Перепрошую", "Excuse me", 5, true)
            );
            for (Phrase phrase : phrases) {
                mongoTemplate.upsert(
                    Query.query(Criteria.where("_id").is(phrase.getId())),
                    new Update().setOnInsert("labelUk", phrase.getLabelUk())
                        .setOnInsert("labelEn", phrase.getLabelEn())
                        .setOnInsert("sortOrder", phrase.getSortOrder())
                        .setOnInsert("isActive", true),
                    Phrase.class
                );
            }
        };
    }
}
