package com.howtosaymap.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.howtosaymap.model.Phrase;
import java.util.*;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.stereotype.Service;

@Service
public class PhraseDetails {
    private final MongoTemplate mongo;
    private final RecordingService recordings;
    private final AtlasCatalog catalog;
    private final ObjectMapper mapper;

    public PhraseDetails(MongoTemplate mongo, RecordingService recordings, AtlasCatalog catalog, ObjectMapper mapper) {
        this.mongo = mongo;
        this.recordings = recordings;
        this.catalog = catalog;
        this.mapper = mapper;
    }

    public record Translation(String language, String text, boolean hasAudio, String recordingId,
                              String contextUk, String contextEn) {}
    public record Details(Phrase phrase, List<Map<String,Object>> recordings, Collection<Translation> translations) {}

    public List<Phrase> searchable(List<Phrase> phrases) {
        Map<String,Set<String>> index = new HashMap<>();
        Map<String,Integer> counts = new HashMap<>();
        for (var phrase : phrases) index.put(phrase.getId(),new LinkedHashSet<>(phrase.getAliases()));
        for (String collection : List.of("archive","recordings")) {
            var criteria = Criteria.where("status").is("approved").and("phraseKey").in(index.keySet());
            boolean community = collection.equals("recordings");
            if (community) criteria.and("audioKey").ne(null);
            var query = Query.query(criteria);
            query.fields().include("phraseKey").include("phraseText").include("language");
            for (var row : mongo.find(query,Document.class,collection)) {
                String id = row.getString("phraseKey"), text = row.getString("phraseText");
                if (text != null && (!community || catalog.matches(id,row.getString("language"),text))) {
                    index.get(id).add(text);
                    counts.merge(id, 1, Integer::sum);
                }
            }
        }
        phrases.forEach(p -> {
            p.setAliases(List.copyOf(index.get(p.getId())));
            p.setVoiceCount(counts.getOrDefault(p.getId(), 0));
        });
        return phrases;
    }

    public Details get(Phrase phrase) {
        String key = phrase.getId();
        List<Map<String,Object>> rows = new ArrayList<>();
        var query = Query.query(Criteria.where("phraseKey").is(key).and("status").is("approved"));
        for (Document doc : mongo.find(query,Document.class,"archive")) {
            doc.remove("_id");
            doc.remove("reported");
            rows.add(doc);
        }
        for (var voice : recordings.getApprovedRecordings(key,null)) {
            var row = mapper.convertValue(voice,new TypeReference<Map<String,Object>>() {});
            var place = catalog.place(voice.city());
            row.put("city",place.uk());
            row.put("cityEn",place.en());
            rows.add(row);
        }
        var terms = new LinkedHashMap<String,Translation>();
        phrase.getWords().forEach((lang,text) -> add(terms,key,lang,text,null));
        for (var row : rows) {
            String code = catalog.language((String) row.get("language")).split("-")[0];
            Locale locale = Locale.forLanguageTag(code);
            row.put("languageUk",code.equals("gsw") ? "Швейцарська німецька" : locale.getDisplayLanguage(Locale.forLanguageTag("uk")));
            row.put("languageEn",code.equals("gsw") ? "Swiss German" : locale.getDisplayLanguage(Locale.ENGLISH));
            add(terms,key,code,(String)row.get("phraseText"),(String)row.get("id"));
        }
        return new Details(phrase,rows,terms.values());
    }

    private void add(Map<String,Translation> terms, String key, String lang, String text, String id) {
        String variant = lang + ":" + text.trim().toLowerCase(Locale.ROOT);
        if (terms.containsKey(variant) && terms.get(variant).hasAudio()) return;
        String[] context = switch (key + ":" + variant) {
            case "hello:fr:salut" -> new String[]{"неформально","informal"};
            case "hello:fr:bonjour" -> new String[]{"нейтрально","neutral"};
            case "hello:pt:olá" -> new String[]{"Португалія · PT","Portugal · PT"};
            case "hello:pt:oi" -> new String[]{"Бразилія · BR","Brazil · BR"};
            default -> new String[]{"",""};
        };
        terms.put(variant,new Translation(lang,text,id != null,id,context[0],context[1]));
    }
}
