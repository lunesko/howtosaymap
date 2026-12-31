package com.howtosaymap.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.howtosaymap.model.Phrase;
import com.howtosaymap.repository.PhraseRepository;
import com.mongodb.*;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.model.IndexOptions;
import com.mongodb.client.model.UpdateOptions;
import java.io.IOException;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.bson.Document;
import org.bson.types.Binary;
import org.bson.conversions.Bson;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import static com.mongodb.client.model.Filters.*;
import static com.mongodb.client.model.Updates.*;
import static com.howtosaymap.service.AudioSources.*;

@Service
@Order(Ordered.LOWEST_PRECEDENCE)
public class ArchiveImports implements ApplicationRunner {
    private final MongoCollection<Document> rows;
    private final AudioSources sources;
    private final ObjectMapper mapper;
    private final PhraseRepository phrases;
    private final AtlasCatalog catalog;
    private final Set<String> original=new HashSet<>();
    private static final Map<String,double[]> AREAS=Map.of(
        "uk",new double[]{49,32},"en",new double[]{52,-1},"de",new double[]{51,10},
        "pl",new double[]{52,19},"es",new double[]{40,-4},"fr",new double[]{47,2},
        "it",new double[]{43,12},"ja",new double[]{36,138},"pt",new double[]{39,-8});

    public ArchiveImports(MongoTemplate mongo,AudioSources sources,ObjectMapper mapper,
                          PhraseRepository phrases,AtlasCatalog catalog) {
        this.rows=mongo.getCollection("archive");
        this.sources=sources;
        this.mapper=mapper;
        this.phrases=phrases;
        this.catalog=catalog;
        for(var voice:catalog.voices()){
            String url=URLDecoder.decode(voice.get("source").toString(),StandardCharsets.UTF_8);
            if(url.contains("/wiki/File:"))original.add(url.substring(url.indexOf("File:")).replace(' ','_'));
        }
    }

    record Seed(String phraseKey,String phraseText,String language,String credit,String license,
                String fileTitle,String scope,String place,String reviewNote) {}

    @Override public void run(ApplicationArguments args) throws IOException {
        rows.createIndex(new Document("importDigest",1),new IndexOptions().unique(true).sparse(true));
        try(var in=new ClassPathResource("imports.json").getInputStream()){
            for(Seed seed:mapper.readValue(in,Seed[].class)){
                var c=commons(seed.fileTitle(),seed.credit(),seed.license(),seed.reviewNote());
                enqueue(seed.phraseKey(),seed.language(),seed.phraseText(),c,seed.scope(),seed.place());
            }
        }
    }

    private static String digest(byte[] input){
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input));}
        catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
    private boolean enqueue(String key,String lang,String text,Candidate c,String scope,String place){
        if(!LICENSES.containsKey(c.license())||c.credit().isBlank()||original.contains(c.ref()))return false;
        String id="atlas-import-"+digest((c.provider()+":"+c.ref()).getBytes(StandardCharsets.UTF_8));
        String licenseUrl=c.license().equals("Public domain")?c.source():LICENSES.get(c.license());
        Document row=new Document("id",id).append("status","pending").append("importProvider",c.provider())
            .append("importRef",c.ref()).append("reviewNote",c.note()).append("language",lang)
            .append("source",c.source()).append("license",c.license()).append("licenseUrl",licenseUrl)
            .append("credit",c.credit()).append("speakerName",c.credit()).append("phraseKey",key)
            .append("phraseText",text).append("scope",scope).append("attributionUrl",c.attribution())
            .append("audioUrl","/api/archive/"+id+"/audio").append("changes","PCM WAV · mono · 16 kHz");
        if(scope.equals("city")){
            var city=catalog.place(place);
            if(city.lat()==0 && city.lon()==0)throw new IllegalArgumentException(place);
            row.append("city",city.uk()).append("cityEn",city.en()).append("lat",city.lat()).append("lng",city.lon());
        }else if(scope.equals("country")){
            boolean us=place.equals("США");
            if(!us&&!place.equals("Австралія"))throw new IllegalArgumentException(place);
            row.append("city",place).append("cityEn",us?"United States":"Australia")
                .append("lat",us?39.8:-25.3).append("lng",us?-98.6:133.8);
        }else{
            double[] pos=AREAS.get(lang);
            row.append("city","Мовний ареал").append("cityEn","Language area").append("lat",pos[0]).append("lng",pos[1]);
        }
        return rows.updateOne(eq("_id",id),new Document("$setOnInsert",row),new UpdateOptions().upsert(true))
            .getUpsertedId()!=null;
    }

    public synchronized int discover(String provider,String key,String lang) {
        if(!Set.of("commons","tatoeba").contains(provider)||!AREAS.containsKey(lang))throw invalid();
        String word=phrases.findById(key).filter(Phrase::isActive).map(p->p.getWords().get(lang))
            .filter(s->!s.isBlank()).orElseThrow(ArchiveImports::invalid);
        try {
            int count=0;
            for(var c:sources.search(provider,lang,word)){
                if(enqueue(key,lang,word,c,"area",""))count++;
            }
            return count;
        } catch(IOException e){throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);}
    }

    public Map<String,Object> list(String status,int page){
        if(page<0 || page>100000)throw invalid();
        Map<String,Long> counts=new LinkedHashMap<>();
        Bson imported=exists("importProvider");
        for(String s:List.of("pending","ready","approved","rejected"))
            counts.put(s,rows.countDocuments(and(imported,eq("status",s))));
        if(!counts.containsKey(status))throw invalid();
        var result=rows.find(and(imported,eq("status",status))).projection(new Document("importAudio",0))
            .sort(new Document("phraseKey",1).append("id",1)).skip(page*20).limit(20).into(new ArrayList<>());
        return Map.of("rows",result,"counts",counts);
    }

    private static Bson item(String id) { return and(eq("_id",id),exists("importProvider")); }
    private static ResponseStatusException invalid(){return new ResponseStatusException(HttpStatus.BAD_REQUEST);}
    private static ResponseStatusException conflict(){return new ResponseStatusException(HttpStatus.CONFLICT);}

    public synchronized void prepare(String id){
        Bson filter=and(item(id),eq("status","pending"));
        Document row=rows.find(filter).first();
        if(row==null)throw conflict();
        if(!LICENSES.containsKey(row.getString("license")))throw invalid();
        try{
            byte[] data=sources.download(row.getString("importProvider"),row.getString("importRef"));
            var update=combine(set("importAudio",new Binary(data)),set("importDigest",digest(data)),
                set("durationMs",(data.length-44)/32),set("status","ready"));
            if(rows.updateOne(filter,update).getModifiedCount()!=1)throw conflict();
        }catch(MongoWriteException e){
            if(e.getCode()!=11000)throw e;
            rows.updateOne(filter,combine(set("status","rejected"),set("reviewNote","Дублікат аудіофайлу")));
            throw conflict();
        }catch(IOException e){throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);}
    }

    public byte[] audio(String id,boolean admin){
        Bson visible=admin?in("status","approved","ready"):eq("status","approved");
        var row=rows.find(and(item(id),visible,exists("importAudio"))).projection(new Document("importAudio",1)).first();
        if(row==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return row.get("importAudio",Binary.class).getData();
    }

    public void review(String id,String decision,boolean confirmed){
        Bson filter=item(id), update;
        if(decision.equals("approve")){
            if(!confirmed)throw invalid();
            filter=and(filter,eq("status","ready"),exists("importAudio"),in("license",LICENSES.keySet()));
            update=combine(set("status","approved"),set("reviewedAt",new Date()));
        }else if(decision.equals("reject")){
            filter=and(filter,in("status","pending","ready","approved"));
            update=combine(set("status","rejected"),unset("importAudio"),unset("importDigest"),set("reported",false));
        }else if(decision.equals("restore")){
            filter=and(filter,eq("status","rejected"));
            update=set("status","pending");
        }else throw invalid();
        if(rows.updateOne(filter,update).getModifiedCount()!=1)throw conflict();
    }
}
