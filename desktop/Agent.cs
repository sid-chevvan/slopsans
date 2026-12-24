using System;
using System.IO;
using System.Net;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Windows.Forms;

// Lets AI agents (Claude Code, ChatGPT/Codex and any other MCP client) read and edit drafts while the app is open.
// Opt-in, localhost only, and every request needs the private token from the app's "AI agents" dialog.
sealed partial class Writer {
    HttpListener agentListener;
    int agentPort;
    sealed class AgentPrefs { public bool enabled; public string token; }
    AgentPrefs agentConfig;
    string agentFile { get { return Path.Combine(storage, "Agent-v1.json"); } }
    AgentPrefs agentPrefs() {
        if(agentConfig!=null) return agentConfig;
        try { agentConfig=json.Deserialize<AgentPrefs>(File.ReadAllText(agentFile)); } catch {}
        if(agentConfig==null||String.IsNullOrEmpty(agentConfig.token)||agentConfig.token.Length<32){
            var bytes=new byte[24]; using(var rng=RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            agentConfig=new AgentPrefs{enabled=false,token=BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant()};
            agentSave();
        }
        return agentConfig;
    }
    void agentSave(){ try{ Directory.CreateDirectory(storage); File.WriteAllText(agentFile,json.Serialize(agentConfig)); }catch{} }
    object agentStatus(){
        var p=agentPrefs();
        string url=agentListener==null?"":"http://127.0.0.1:"+agentPort+"/mcp";
        return new Dictionary<string,object>{{"enabled",agentListener!=null},{"url",url},{"token",p.token}};
    }
    void agentStartIfEnabled(){ if(agentPrefs().enabled) agentStart(); }
    void agentStart(){
        if(agentListener!=null) return;
        for(int port=47821;port<47831;port++){
            var l=new HttpListener();
            l.Prefixes.Add("http://127.0.0.1:"+port+"/");
            try{ l.Start(); agentListener=l; agentPort=port; break; } catch { try{l.Close();}catch{} }
        }
        if(agentListener==null) throw new Exception("Couldn't open a local port for agents.");
        agentPrefs().enabled=true; agentSave();
        var listener=agentListener;
        Task.Run(async()=>{
            while(listener.IsListening){
                HttpListenerContext c;
                try{ c=await listener.GetContextAsync(); } catch { break; }
                var ignore=Task.Run(()=>agentHandle(c));
            }
        });
    }
    void agentStop(){
        var l=agentListener; agentListener=null;
        if(l!=null){ try{l.Stop();l.Close();}catch{} }
        agentPrefs().enabled=false; agentSave();
    }
    static void agentReply(HttpListenerContext c,int status,string body,string type){
        try{
            var data=Encoding.UTF8.GetBytes(body??"");
            c.Response.StatusCode=status; c.Response.ContentType=type; c.Response.ContentLength64=data.Length;
            c.Response.OutputStream.Write(data,0,data.Length);
        }catch{} finally { try{c.Response.Close();}catch{} }
    }
    static bool same(string a,string b){
        if(a==null||b==null||a.Length!=b.Length) return false;
        int diff=0; for(int i=0;i<a.Length;i++) diff|=a[i]^b[i]; return diff==0;
    }
    const string agentTools=@"[
{""name"":""list_drafts"",""description"":""List every draft in Slop Sans with its id, title, last-saved time and whether it is the open one."",""inputSchema"":{""type"":""object"",""properties"":{}}},
{""name"":""read_draft"",""description"":""Read a draft as Markdown. Omit id for the draft that is open in the app."",""inputSchema"":{""type"":""object"",""properties"":{""id"":{""type"":""string""}}}},
{""name"":""create_draft"",""description"":""Create a new draft from Markdown and open it."",""inputSchema"":{""type"":""object"",""properties"":{""title"":{""type"":""string""},""markdown"":{""type"":""string""}},""required"":[""markdown""]}},
{""name"":""write_draft"",""description"":""Replace the whole content of a draft with Markdown. Omit id for the open draft."",""inputSchema"":{""type"":""object"",""properties"":{""id"":{""type"":""string""},""markdown"":{""type"":""string""}},""required"":[""markdown""]}},
{""name"":""append_to_draft"",""description"":""Add Markdown to the end of a draft. Omit id for the open draft."",""inputSchema"":{""type"":""object"",""properties"":{""id"":{""type"":""string""},""markdown"":{""type"":""string""}},""required"":[""markdown""]}},
{""name"":""replace_in_draft"",""description"":""Find and replace text in a draft's Markdown. Fails if the text is not found, or is found more than once unless all is true."",""inputSchema"":{""type"":""object"",""properties"":{""id"":{""type"":""string""},""find"":{""type"":""string""},""replace"":{""type"":""string""},""all"":{""type"":""boolean""}},""required"":[""find"",""replace""]}},
{""name"":""open_draft"",""description"":""Open a draft in the app so the user sees it."",""inputSchema"":{""type"":""object"",""properties"":{""id"":{""type"":""string""}},""required"":[""id""]}}
]";
    Task<string> agentCallPage(string name,object args){
        var done=new TaskCompletionSource<string>();
        BeginInvoke(new Action(async()=>{
            try{
                if(view.IsDisposed||view.CoreWebView2==null||view.CoreWebView2.Source!=Home){ done.SetResult("{\"error\":\"Slop Sans isn't showing the editor right now.\"}"); return; }
                string js="(()=>{try{return JSON.stringify(window.slopAgent?window.slopAgent.run("+json.Serialize(name)+","+json.Serialize(args??new Dictionary<string,object>())+"):{error:'Slop Sans is still loading.'})}catch(e){return JSON.stringify({error:String(e&&e.message||e)})}})()";
                var raw=await view.CoreWebView2.ExecuteScriptAsync(js);
                done.SetResult(json.Deserialize<string>(raw));
            }catch(Exception ex){ done.SetResult(json.Serialize(new Dictionary<string,object>{{"error",ex.Message}})); }
        }));
        return done.Task;
    }
    async Task agentHandle(HttpListenerContext c){
        try{
            var req=c.Request;
            string host=req.Headers["Host"]??"";
            if((host!="127.0.0.1:"+agentPort&&host!="localhost:"+agentPort)||req.Headers["Origin"]!=null){ agentReply(c,403,"Forbidden","text/plain"); return; }
            if(req.Url.AbsolutePath!="/mcp"){ agentReply(c,404,"Not found","text/plain"); return; }
            if(!same(req.Headers["Authorization"],"Bearer "+agentPrefs().token)){
                c.Response.AddHeader("WWW-Authenticate","Bearer"); agentReply(c,401,"Unauthorized","text/plain"); return;
            }
            if(req.HttpMethod!="POST"){ c.Response.AddHeader("Allow","POST"); agentReply(c,405,"Use POST","text/plain"); return; }
            string body; using(var r=new StreamReader(req.InputStream,Encoding.UTF8)) body=r.ReadToEnd();
            object parsed=json.DeserializeObject(body);
            var batch=parsed as object[];
            var replies=new List<object>();
            foreach(var item in batch!=null?batch:new object[]{parsed}){
                var one=await agentRpc(item as Dictionary<string,object>);
                if(one!=null) replies.Add(one);
            }
            if(replies.Count==0){ agentReply(c,202,"","text/plain"); return; }
            agentReply(c,200,json.Serialize(batch!=null?(object)replies:replies[0]),"application/json");
        }catch{ agentReply(c,400,"{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32700,\"message\":\"Parse error\"}}","application/json"); }
    }
    async Task<object> agentRpc(Dictionary<string,object> msg){
        if(msg==null) return null;
        object id=msg.ContainsKey("id")?msg["id"]:null;
        string method=msg.ContainsKey("method")?msg["method"] as string:null;
        if(method==null||id==null) return null; // notifications and stray responses
        Func<object,object> ok=(result)=>new Dictionary<string,object>{{"jsonrpc","2.0"},{"id",id},{"result",result}};
        Func<int,string,object> fail=(code,text)=>new Dictionary<string,object>{{"jsonrpc","2.0"},{"id",id},{"error",new Dictionary<string,object>{{"code",code},{"message",text}}}};
        var ps=msg.ContainsKey("params")?msg["params"] as Dictionary<string,object>:null;
        switch(method){
            case "initialize": {
                string wanted=ps!=null&&ps.ContainsKey("protocolVersion")?ps["protocolVersion"] as string:null;
                var known=new[]{"2025-06-18","2025-03-26","2024-11-05"};
                return ok(new Dictionary<string,object>{
                    {"protocolVersion",Array.IndexOf(known,wanted)>=0?wanted:known[0]},
                    {"capabilities",new Dictionary<string,object>{{"tools",new Dictionary<string,object>()}}},
                    {"serverInfo",new Dictionary<string,object>{{"name","slopsans"},{"version","1.0"}}},
                    {"instructions","Slop Sans is the user's writing app. Drafts are Markdown. Edits appear live in the open window, so prefer replace_in_draft or append_to_draft for small changes."}});
            }
            case "ping": return ok(new Dictionary<string,object>());
            case "tools/list": return ok(new Dictionary<string,object>{{"tools",json.DeserializeObject(agentTools)}});
            case "tools/call": {
                string name=ps!=null&&ps.ContainsKey("name")?ps["name"] as string:null;
                var args=ps!=null&&ps.ContainsKey("arguments")?ps["arguments"]:null;
                if(name==null) return fail(-32602,"Missing tool name");
                string text=await agentCallPage(name,args);
                bool bad=false;
                try{ var d=json.DeserializeObject(text) as Dictionary<string,object>; bad=d!=null&&d.ContainsKey("error"); }catch{}
                return ok(new Dictionary<string,object>{
                    {"content",new object[]{new Dictionary<string,object>{{"type","text"},{"text",text}}}},{"isError",bad}});
            }
            default: return fail(-32601,"Method not found");
        }
    }

    // Assistant panel: runs a coding agent that speaks the Agent Client Protocol over stdin/stdout.
    // The panel's own page is the only caller, and the command is whatever the user typed in the panel.
    System.Diagnostics.Process acpProc;
    StreamWriter acpIn;
    readonly object acpLock=new object();
    void acpPost(string kind,string text){
        try {
            BeginInvoke(new Action(()=>{
                if(view.IsDisposed||view.CoreWebView2==null||view.CoreWebView2.Source!=Home) return;
                view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new Dictionary<string,object>{{"acp",kind},{"text",text}}));
            }));
        } catch {}
    }
    object acpStart(string command){
        acpStop();
        if(String.IsNullOrWhiteSpace(command)) throw new Exception("Enter the command that starts your agent.");
        var home=(prefs!=null&&!String.IsNullOrEmpty(prefs.home)&&Directory.Exists(prefs.home))?prefs.home:Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        var info=new System.Diagnostics.ProcessStartInfo("cmd.exe","/d /s /c "+command);
        info.UseShellExecute=false;
        info.RedirectStandardInput=true;
        info.RedirectStandardOutput=true;
        info.RedirectStandardError=true;
        info.CreateNoWindow=true;
        info.StandardOutputEncoding=new UTF8Encoding(false);
        info.StandardErrorEncoding=new UTF8Encoding(false);
        info.WorkingDirectory=home;
        var proc=new System.Diagnostics.Process();
        proc.StartInfo=info;
        proc.EnableRaisingEvents=true;
        proc.OutputDataReceived+=(s,a)=>{ if(a.Data!=null) acpPost("line",a.Data); };
        proc.ErrorDataReceived+=(s,a)=>{ if(a.Data!=null) acpPost("err",a.Data); };
        proc.Exited+=(s,a)=>{ int code=0; try{code=proc.ExitCode;}catch{} if(object.ReferenceEquals(acpProc,proc)) acpPost("exit",code.ToString()); };
        lock(acpLock){
            proc.Start();
            acpProc=proc;
            acpIn=new StreamWriter(proc.StandardInput.BaseStream,new UTF8Encoding(false)){AutoFlush=true,NewLine="\n"};
        }
        proc.BeginOutputReadLine();
        proc.BeginErrorReadLine();
        return new Dictionary<string,object>{{"cwd",home}};
    }
    void acpSend(string line){
        lock(acpLock){
            if(acpProc==null||acpProc.HasExited||acpIn==null) throw new Exception("The assistant isn’t running.");
            acpIn.WriteLine(line);
        }
    }
    void acpStop(){
        System.Diagnostics.Process proc;
        lock(acpLock){ proc=acpProc; acpProc=null; acpIn=null; }
        if(proc==null) return;
        try {
            if(!proc.HasExited){
                var kill=System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("taskkill","/T /F /PID "+proc.Id){CreateNoWindow=true,UseShellExecute=false});
                if(kill!=null) kill.WaitForExit(3000);
            }
        } catch {}
    }
}
