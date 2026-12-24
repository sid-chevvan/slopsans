using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using Microsoft.Web.WebView2.Core;

sealed partial class Writer {
    public sealed class Binding {
        public string path, hash;
        public bool owned, bom, crlf;
    }
    public sealed class FileSettings {
        public string home;
        public Dictionary<string, Binding> files=new Dictionary<string, Binding>();
    }
    public sealed class Request {
        public string op, key, title, contents, fileType, command, line;
        public int request;
    }
    readonly JavaScriptSerializer json=new JavaScriptSerializer { MaxJsonLength=32*1024*1024, RecursionLimit=250 };
    FileSettings prefs;
    string storage { get { return Path.GetDirectoryName(profile); } }
    string configFile { get { return Path.Combine(storage, "Files-v1.json"); } }
    string suggested {
        get {
#if DISKTEST
            return Path.Combine(storage, "Documents","SlopSans");
#else
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "SlopSans");
#endif
        }
    }
    static string digest(byte[] data) {
        using(var sha=SHA256.Create()) return Convert.ToBase64String(sha.ComputeHash(data));
    }
    static string kind(string path) {
        switch(Path.GetExtension(path).ToLowerInvariant()){
            case ".slop": return "slop";
            case ".md": case ".markdown": return "md";
            case ".txt": return "txt";
            case ".tex": case ".latex": case ".ltx": return "tex";
            default: throw new Exception("Open a .md, .txt or .tex file.");
        }
    }
    static void storeBytes(string path, byte[] bytes, bool replace) {
        var tmp=Path.Combine(Path.GetDirectoryName(path), ".slop-"+Guid.NewGuid().ToString("N")+".tmp");
        try {
            using(var stream=new FileStream(tmp, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                stream.Write(bytes,0,bytes.Length); stream.Flush(true);
            }
            if(replace) File.Replace(tmp,path,null); else File.Move(tmp,path);
        } finally { if(File.Exists(tmp)) File.Delete(tmp); }
    }
    void persist() {
        Directory.CreateDirectory(storage);
        storeBytes(configFile,new UTF8Encoding(false).GetBytes(json.Serialize(prefs)),File.Exists(configFile));
    }
    object info(string id,Binding link) {
        return new { id, name=Path.GetFileName(link.path), path=link.path, format=kind(link.path) };
    }
    static string cleanName(string title) {
        var s=(title??"").Trim();
        foreach(char ch in Path.GetInvalidFileNameChars()) s=s.Replace(ch,'_');
        if(s.Length>72) s=s.Substring(0,72).TrimEnd();
        s=s.TrimEnd('.',' ');
        if(s.Length==0) s="Untitled";
        if(Regex.IsMatch(s,@"^(CON|NUL|PRN|AUX|COM[0-9]|LPT[0-9])(\.|$)",RegexOptions.IgnoreCase)) s="_"+s;
        return s;
    }
    static string freePath(string folder,string title,string ext) {
        var stem=cleanName(title);
        for(int i=1;i<10000;i++) {
            var path=Path.Combine(folder,stem+(i==1?"":" "+i)+"."+ext);
            if(!File.Exists(path)&&!Directory.Exists(path)) return path;
        }
        throw new Exception("Choose a different file name.");
    }
    object openDisk(string path) {
        var format=kind(path);
        if(new FileInfo(path).Length>9000000) throw new Exception("Choose a file smaller than 9 MB.");
        var bytes=File.ReadAllBytes(path);
        bool bom=bytes.Length>=3 && bytes[0]==239 && bytes[1]==187 && bytes[2]==191;
        var text=new UTF8Encoding(false,true).GetString(bytes,bom?3:0,bytes.Length-(bom?3:0));
        if(text.IndexOf('\0')>=0) throw new Exception("This file is not UTF-8 text.");
        var id=prefs.files.FirstOrDefault(pair=>String.Equals(pair.Value.path,path,StringComparison.OrdinalIgnoreCase)).Key;
        if(id==null) id=Guid.NewGuid().ToString();
        var link=new Binding { path=path,hash=digest(bytes),bom=bom,crlf=text.Contains("\r\n") };
        prefs.files[id]=link;
        persist();
        return new { file=info(id,link), contents=text };
    }
    object writeDisk(Request req) {
        Guid valid;
        if(!Guid.TryParseExact(req.key,"D",out valid)||req.contents==null) throw new Exception("Invalid document.");
        Binding link;
        bool existing=prefs.files.TryGetValue(req.key,out link);
        if(!existing) {
            if(String.IsNullOrEmpty(prefs.home) || !Directory.Exists(prefs.home)) throw new Exception("Choose a home folder to save.");
            if(req.fileType!="md" && req.fileType!="tex" && req.fileType!="txt") throw new Exception("Choose a supported file format.");
            link=new Binding{owned=true,path=freePath(prefs.home,req.title,req.fileType)};
        }
        if(kind(link.path)!=req.fileType) throw new Exception("File format has changed. Reopen the file.");
        var value=link.crlf ? req.contents.Replace("\r\n","\n").Replace("\n","\r\n") : req.contents;
        var data=new UTF8Encoding(false,true).GetBytes(value);
        if(link.bom) data=new byte[]{239,187,191}.Concat(data).ToArray();
        var hash=digest(data);
        if(existing) {
            if(!File.Exists(link.path)) throw new Exception("File moved or missing. Use Save a copy.");
            if((File.GetAttributes(link.path)&FileAttributes.ReparsePoint)!=0) throw new Exception("Choose a regular file to save.");
            if(new FileInfo(link.path).Length>32000000) throw new Exception("File changed on disk. Use Save a copy.");
            var before=File.ReadAllBytes(link.path);
            if(digest(before)!=link.hash) throw new Exception("File changed outside Slop Sans. Use Save a copy or reopen it.");
            if(!link.owned && hash!=link.hash) {
                var backups=Path.Combine(storage,"Backups");
                Directory.CreateDirectory(backups);
                var original=Path.Combine(backups,req.key+Path.GetExtension(link.path));
                if(!File.Exists(original)) storeBytes(original,before,false);
            }
        }
        if(hash!=link.hash) storeBytes(link.path,data,existing);
        link.hash=hash;
        if(existing && link.owned && !String.IsNullOrWhiteSpace(req.title)) {
            var old=Path.GetFileNameWithoutExtension(link.path);
            var name=cleanName(req.title);
            if(!String.Equals(old,name,StringComparison.OrdinalIgnoreCase) &&
                !Regex.IsMatch(old,"^"+Regex.Escape(name)+@" \d+$")) {
                var next=freePath(Path.GetDirectoryName(link.path),name,req.fileType);
                try { File.Move(link.path,next); link.path=next; } catch(IOException) {}
            }
        }
        prefs.files[req.key]=link;
        persist();
        return info(req.key,link);
    }
    object handleFile(Request req) {
        if(prefs==null) prefs=File.Exists(configFile)?json.Deserialize<FileSettings>(File.ReadAllText(configFile)):new FileSettings();
        switch(req.op){
            case "status":
                return new {home=prefs.home,suggested,files=prefs.files.Select(pair=>info(pair.Key,pair.Value)).ToArray()};
            case "default":
                Directory.CreateDirectory(suggested);
                prefs.home=suggested;persist();return prefs.home;
            case "folder":
                using(var picker=new FolderBrowserDialog()){
                    picker.Description="Choose the home folder for new Slop Sans pages";
                    picker.ShowNewFolderButton=true;
                    picker.SelectedPath=prefs.home??Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                    if(picker.ShowDialog(this)!=DialogResult.OK) return null;
                    prefs.home=picker.SelectedPath;persist();return prefs.home;
                }
            case "open":
#if DISKTEST
                return openDisk(Path.Combine(storage,"External.md"));
#else
                using(var picker=new OpenFileDialog()){
                    picker.Title="Open in Slop Sans";
                    picker.Filter="Writing files|*.md;*.markdown;*.txt;*.tex;*.ltx;*.latex";
                    picker.InitialDirectory=prefs.home;
                    picker.CheckFileExists=true;
                    picker.RestoreDirectory=true;
                    if(picker.ShowDialog(this)!=DialogResult.OK) return null;
                    return openDisk(picker.FileName);
                }
#endif
            case "write": return writeDisk(req);
            case "agent-status": return agentStatus();
            case "agent-on": agentStart(); return agentStatus();
            case "agent-off": agentStop(); return agentStatus();
            case "acp-start": return acpStart(req.command);
            case "acp-send": acpSend(req.line); return true;
            case "acp-stop": acpStop(); return true;
            default: throw new Exception("Unsupported action.");
        }
    }
    void Files(object sender,CoreWebView2WebMessageReceivedEventArgs args){
        if(args.Source!=Home || view.CoreWebView2.Source!=Home) return;
        Request req;
        try {req=json.Deserialize<Request>(args.WebMessageAsJson);} catch{return;}
        if(req==null) return;
        BeginInvoke(new Action(()=>{
            if(view.IsDisposed||view.CoreWebView2.Source!=Home)return;
            string response;
            try { response=json.Serialize(new {request=req.request,result=handleFile(req)}); }
            catch(Exception ex){response=json.Serialize(new {request=req.request,error=ex.Message});}
            if(!view.IsDisposed&&view.CoreWebView2.Source==Home) view.CoreWebView2.PostWebMessageAsJson(response);
        }));
    }
}
