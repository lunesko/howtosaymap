package com.howtosaymap.config;

import com.howtosaymap.model.Phrase;
import com.howtosaymap.model.Recording;
import com.howtosaymap.service.AtlasCatalog;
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
        MongoTemplate mongoTemplate, AtlasCatalog catalog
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

            // Sync dictionary words/aliases/order from atlas.json while preserving manual label/visibility overrides.
            for (var term : catalog.terms()) {
                var query = Query.query(Criteria.where("_id").is(term.id()));
                mongoTemplate.upsert(query, new Update()
                    .setOnInsert("labelUk", term.labelUk()).setOnInsert("labelEn", term.labelEn())
                    .setOnInsert("isActive", true)
                    .set("sortOrder", term.sortOrder())
                    .set("words", term.words())
                    .set("aliases", term.aliases()), Phrase.class);
            }
            for (var voice : catalog.voices()) {
                var changes = new Update();
                voice.forEach((field, value) -> {
                    if ("status".equals(field)) {
                        changes.setOnInsert(field, value);
                    } else {
                        changes.set(field, value);
                    }
                });
                changes.setOnInsert("reported", false);
                mongoTemplate.upsert(Query.query(Criteria.where("_id").is(voice.get("id"))), changes, "archive");
            }
            mongoTemplate.updateMulti(Query.query(Criteria.where("scope").exists(false)),
                new Update().set("scope","city"), Recording.class);
        };
    }
}
