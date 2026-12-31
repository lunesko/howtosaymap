package com.howtosaymap.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AudioSourcesTest {
    final ObjectMapper json=new ObjectMapper();

    @Test void sentenceLicenceCannotSubstituteForAudioLicence() throws Exception {
        var root=json.readTree("""
            {"data":[{"lang":"eng","text":"How are you?","id":12,"license":"CC0 1.0","audios":[
              {"author":"Alice","id":5,"licence":"CC BY 4.0","attribution_url":"https://example.com/alice"},
              {"author":"B","id":6,"licence":"CC BY-NC 4.0"},
              {"author":"C","id":7,"licence":null},
              {"author":"D","id":8,"licence":"CC BY-ND 4.0"}]}]}
            """);
        var found=AudioSources.sentences(root,"eng","How are you");
        assertEquals(1,found.size());
        assertEquals("5",found.getFirst().ref());
        assertEquals("https://example.com/alice",found.getFirst().attribution());
        assertTrue(AudioSources.sentences(root,"eng","How").isEmpty());
        assertTrue(AudioSources.sentences(root,"ukr","How are you").isEmpty());
    }

    @Test void exactCommonsNamesAndLicences() throws Exception {
        var root=json.readTree("""
            {"query":{"pages":[{"title":"File:En-us-water.ogg","imageinfo":[{"extmetadata":{
             "Artist":{"value":"<b>Alice</b>"},"LicenseShortName":{"value":"CC BY-SA 4.0"}}}]}]}}
            """);
        var found=AudioSources.files(root,"en","Water");
        assertEquals("Alice",found.getFirst().credit());
        assertTrue(AudioSources.files(root,"fr","Water").isEmpty());
        assertTrue(AudioSources.files(root,"en","Sea water").isEmpty());
        assertTrue(AudioSources.files(json.readTree(root.toString().replace("BY-SA","BY-NC")),"en","Water").isEmpty());
        assertFalse(AudioSources.allowed(URI.create("http://commons.wikimedia.org")));
        assertFalse(AudioSources.allowed(URI.create("https://example.org/file.ogg")));
    }
}
