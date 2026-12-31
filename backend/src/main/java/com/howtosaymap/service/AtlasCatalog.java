package com.howtosaymap.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class AtlasCatalog {
    public record Term(String id, String labelUk, String labelEn, int sortOrder,
                       Map<String,String> words, List<String> aliases) {}
    public record Context(String uk, String en) {}
    public record Place(String uk, String en, double lat, double lon) {}
    private record Data(List<Term> phrases, Map<String,Context> contexts, List<Map<String,Object>> voices, List<Place> places) {}
    private final Data data;

    public AtlasCatalog(ObjectMapper mapper) throws IOException {
        try (var in = new ClassPathResource("atlas.json").getInputStream()) {
            data = mapper.readValue(in, Data.class);
        }
    }
    public List<Term> terms() { return data.phrases(); }
    public List<Map<String,Object>> voices() { return data.voices(); }

    public Context context(String phraseKey, String language, String text) {
        if (data.contexts() == null) return new Context("", "");
        String key = phraseKey + ":" + language + ":" + text.trim().toLowerCase(Locale.ROOT);
        return data.contexts().getOrDefault(key, new Context("", ""));
    }

    public Place place(String text) {
        String name = text.trim();
        return data.places().stream()
            .filter(p -> name.equalsIgnoreCase(p.uk()) || name.equalsIgnoreCase(p.en()))
            .findFirst().orElse(new Place(name,name,0,0));
    }

    public String language(String value) {
        String code = switch(value.trim().toLowerCase(Locale.ROOT)) {
            case "ua", "ukrainian", "українська" -> "uk";
            case "english", "англійська" -> "en";
            case "swiss german", "швейцарська німецька" -> "gsw";
            default -> value.trim().replace('_','-');
        };
        if (!code.matches("(?i)[a-z]{2,3}(-[a-z0-9]{2,8})*"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid language code");
        return Locale.forLanguageTag(code).toLanguageTag();
    }

    private String fold(String value) {
        return value.strip().toLowerCase(Locale.ROOT).replaceAll("[.!?…]+$", "");
    }

    public boolean matches(String id, String language, String text) {
        String word = fold(text);
        if (word.isBlank()) return false;
        if (language.split("-")[0].equalsIgnoreCase("uk") && word.matches(".*[a-z].*")
            && !word.matches(".*[а-яіїєґ].*")) return false;
        if (terms().stream().noneMatch(t -> t.id().equals(id))) return true;
        for (var voice : voices()) {
            if (id.equals(voice.get("phraseKey")) && "approved".equals(voice.get("status"))
                    && language.split("-")[0].equalsIgnoreCase((String)voice.get("language"))
                    && word.equals(fold((String) voice.get("phraseText")))) return true;
        }
        boolean known = false;
        for (Term term : terms()) {
            if (java.util.stream.Stream.concat(term.words().values().stream(),term.aliases().stream())
                    .map(this::fold).anyMatch(word::equals)) {
                if (term.id().equals(id)) return true;
                known = true;
            }
        }
        return !known;
    }
}
