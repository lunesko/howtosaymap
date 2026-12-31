package com.howtosaymap.service;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;

@Component
public class AudioSources {
    private final ObjectMapper mapper;
    public AudioSources(ObjectMapper mapper) { this.mapper = mapper; }

    record Candidate(String provider, String ref, String source, String credit, String license,
                     String attribution, String note) {}
    static final Map<String,String> LICENSES = Map.of(
        "CC BY 3.0 US","https://creativecommons.org/licenses/by/3.0/us/",
        "CC BY 4.0","https://creativecommons.org/licenses/by/4.0/",
        "CC BY-SA 3.0","https://creativecommons.org/licenses/by-sa/3.0/",
        "CC BY-SA 4.0","https://creativecommons.org/licenses/by-sa/4.0/",
        "CC0 1.0","https://creativecommons.org/publicdomain/zero/1.0/",
        "Public domain","https://creativecommons.org/publicdomain/mark/1.0/");
    static final String COMMONS = "https://commons.wikimedia.org/wiki/";
    private static final Set<String> HOSTS = Set.of("commons.wikimedia.org","upload.wikimedia.org",
        "api.tatoeba.org","audio.tatoeba.org","tatoeba.org","downloads.tatoeba.org");
    static String encode(String text) {
        return URLEncoder.encode(text,StandardCharsets.UTF_8).replace("+","%20");
    }
    static String fold(String s) {
        return s.strip().replaceAll("[.!?…]+$","").replace('’','\'').toLowerCase(Locale.ROOT);
    }
    static Candidate commons(String file,String credit,String license,String note) {
        String ref=file.replace(' ','_');
        return new Candidate("commons",ref,COMMONS+"File:"+encode(ref.substring(5)),credit,license,"",note);
    }
    static boolean allowed(URI url) {
        return "https".equals(url.getScheme()) && url.getHost()!=null && HOSTS.contains(url.getHost())
            && url.getUserInfo()==null && url.getPort()==-1;
    }
    byte[] read(URI url) throws IOException {
        long deadline = System.nanoTime()+TimeUnit.SECONDS.toNanos(22);
        for(int hop=0; hop<5 && allowed(url); hop++){
            var connection=(HttpURLConnection)url.toURL().openConnection();
            connection.setRequestProperty("User-Agent","HowToSayMaps/1.0 (https://github.com/lunesko/howtosaymap)");
            connection.setInstanceFollowRedirects(false);
            connection.setReadTimeout(7000);
            connection.setConnectTimeout(4000);
            try {
                int status=connection.getResponseCode();
                if(status>=300 && status<400 && connection.getHeaderField("Location")!=null){
                    url=url.resolve(connection.getHeaderField("Location"));
                    continue;
                }
                if(status!=200)throw new IOException("HTTP "+status);
                try(var in=connection.getInputStream(); var out=new ByteArrayOutputStream()){
                    byte[] buf=new byte[8192];
                    for(int n;(n=in.read(buf))!=-1;){
                        if(out.size()+n>1048576 || System.nanoTime()>deadline)throw new IOException("Transfer limit");
                        out.write(buf,0,n);
                    }
                    return out.toByteArray();
                }
            } finally {connection.disconnect();}
        }
        throw new IOException("Unsupported redirect");
    }

    List<Candidate> search(String provider,String language,String word) throws IOException {
        String iso=Locale.forLanguageTag(language).getISO3Language();
        if(provider.equals("tatoeba")){
            String url="https://api.tatoeba.org/v1/sentences?lang="+iso+"&include=audios&has_audio=yes&limit=20&q="+encode(fold(word));
            return sentences(mapper.readTree(read(URI.create(url))),iso,word);
        }
        String url="https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2"
            +"&generator=search&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=extmetadata"
            +"&gsrsearch="+encode("intitle:\""+fold(word)+"\" filetype:audio");
        return files(mapper.readTree(read(URI.create(url))),language,word);
    }
    static List<Candidate> sentences(JsonNode root,String iso,String word) {
        var result=new ArrayList<Candidate>();
        for(var line:root.path("data")){
            if(!line.path("lang").asText().equals(iso) || !fold(line.path("text").asText()).equals(fold(word))
                    || line.path("id").asLong()<=0)continue;
            for(var audio:line.path("audios")){
                String license=audio.path("licence").asText(""), author=audio.path("author").asText("").strip();
                String attribution=audio.path("attribution_url").asText("");
                if(!LICENSES.containsKey(license)||author.isBlank()||audio.path("id").asLong()<=0)continue;
                if(!attribution.isEmpty() && !attribution.matches("https?://[^\\s]+"))continue;
                result.add(new Candidate("tatoeba",Long.toString(audio.path("id").asLong()),
                    "https://tatoeba.org/en/sentences/show/"+line.path("id").asLong(),author,license,attribution,
                    "Перевірте текст, акцент і умови використання аудіо."));
            }
        }
        return result;
    }
    static List<Candidate> files(JsonNode root,String lang,String word) throws IOException {
        if(root.has("error"))throw new IOException("Commons query failed");
        var result=new ArrayList<Candidate>();
        for(var page:root.path("query").path("pages")){
            String file=page.path("title").asText("");
            if(!file.startsWith("File:") || !file.toLowerCase(Locale.ROOT).endsWith(".ogg"))continue;
            String name=file.substring(5,file.length()-4).replace('_',' ').toLowerCase(Locale.ROOT);
            if(!name.startsWith(lang+"-"))continue;
            String term=name.substring(lang.length()+1);
            if(!term.equals(fold(word)) && !term.matches("[a-z]{2,3}-"+java.util.regex.Pattern.quote(fold(word))))continue;
            var meta=page.path("imageinfo").path(0).path("extmetadata");
            String author=meta.path("Artist").path("value").asText("").replaceAll("<[^>]+>","").strip();
            String license=meta.path("LicenseShortName").path("value").asText("");
            if(license.equalsIgnoreCase("CC BY 3.0 US"))license="CC BY 3.0 US";
            if(!LICENSES.containsKey(license)||author.isBlank()||author.length()>300)continue;
            result.add(commons(file,author,license,"Перевірте автора, мову та ліцензію на сторінці файлу."));
        }
        return result;
    }

    byte[] download(String provider,String ref) throws IOException {
        boolean commons=provider.equals("commons");
        String url=commons ? COMMONS+"Special:FilePath/"+encode(ref.substring(5))
            : "https://api.tatoeba.org/v1/audios/"+Long.parseLong(ref)+"/file";
        return convert(read(URI.create(url)),commons?"ogg":"mp3");
    }

    static byte[] convert(byte[] body,String format) throws IOException {
        Path dir=Files.createTempDirectory("voice-");
        Path input=dir.resolve("input"), output=dir.resolve("voice.wav");
        Process proc=null;
        try {
            Files.write(input,body);
            proc=new ProcessBuilder("ffmpeg","-nostdin","-loglevel","error","-xerror","-protocol_whitelist","file",
                "-f",format,"-i",input.toString(),"-map","0:a:0","-vn","-map_metadata","-1","-ac","1",
                "-ar","16000","-t","10.3","-c:a","pcm_s16le","-bitexact",output.toString())
                .redirectError(ProcessBuilder.Redirect.DISCARD).start();
            if(!proc.waitFor(8,TimeUnit.SECONDS)||proc.exitValue()!=0)throw new IOException("Invalid audio");
            long bytes=Files.size(output)-44;
            if(bytes<9600 || bytes>320000)throw new IOException("Invalid duration");
            return Files.readAllBytes(output);
        } catch(InterruptedException e){
            Thread.currentThread().interrupt();
            throw new IOException(e);
        } finally {
            if(proc!=null && proc.isAlive())proc.destroyForcibly();
            Files.deleteIfExists(input);
            Files.deleteIfExists(output);
            Files.deleteIfExists(dir);
        }
    }
}
