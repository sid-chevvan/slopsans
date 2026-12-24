using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Reflection.AssemblyTitle("Slop Sans")]
[assembly:System.Reflection.AssemblyProduct("Slop Sans Desktop")]
[assembly:System.Reflection.AssemblyVersion("1.0.0.0")]

sealed partial class Writer : Form {
    const string Host="slopsans.example";
    const string Home="https://slopsans.example/index.html";
    readonly WebView2 view=new WebView2();
    static readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SlopSans","Drafts");
    bool allowClose, closing;
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window,int attribute,ref int value,int size);
    static bool SystemDark(){
        try{ var v=Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1); return v is int && (int)v==0; } catch { return false; }
    }
    // Keep the window frame the same colour as the page, so no white bar shows in dark themes.
    void Tint(Color bg,Color fg){
        BackColor=bg; view.DefaultBackgroundColor=bg;
        int dark=((bg.R*299+bg.G*587+bg.B*114)/1000<128)?1:0;
        int caption=bg.R|(bg.G<<8)|(bg.B<<16), text=fg.R|(fg.G<<8)|(fg.B<<16);
        try{
            DwmSetWindowAttribute(Handle,20,ref dark,4);
            DwmSetWindowAttribute(Handle,35,ref caption,4);
            DwmSetWindowAttribute(Handle,34,ref caption,4);
            DwmSetWindowAttribute(Handle,36,ref text,4);
        }catch{}
    }
    async void SyncChrome(object sender,EventArgs e){
        try{
            if(view.CoreWebView2==null) return;
            var raw=await view.CoreWebView2.ExecuteScriptAsync("(()=>{const c=getComputedStyle(document.querySelector('.workspace')||document.body);return c.backgroundColor+'|'+c.color})()");
            var n=System.Text.RegularExpressions.Regex.Matches(raw,@"\d+");
            if(n.Count<6) return;
            Tint(Color.FromArgb(int.Parse(n[0].Value),int.Parse(n[1].Value),int.Parse(n[2].Value)),Color.FromArgb(int.Parse(n[3].Value),int.Parse(n[4].Value),int.Parse(n[5].Value)));
        }catch{}
    }
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window,int how);
    [STAThread] static void Main(){
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first; using(var mutex=new Mutex(true,@"Local\SlopSansDesktop."+Application.ProductVersion+Path.GetFileNameWithoutExtension(Application.ExecutablePath),out first)){
            var current=Process.GetCurrentProcess();
            if(!first) foreach(var proc in Process.GetProcessesByName(current.ProcessName)){
                if(proc.Id==current.Id || proc.SessionId!=current.SessionId) continue;
                try {
                    if(proc.MainModule.FileName!=current.MainModule.FileName || proc.MainWindowHandle==IntPtr.Zero) continue;
                    if(IsIconic(proc.MainWindowHandle)) ShowWindowAsync(proc.MainWindowHandle,9);
                    SetForegroundWindow(proc.MainWindowHandle); return;
                } catch {}
            }
            Application.Run(new Writer());
        }
    }
    Writer(){
        Text="Slop Sans"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=SystemDark()?Color.FromArgb(27,28,31):Color.White;
        view.DefaultBackgroundColor=BackColor;
        StartPosition=FormStartPosition.CenterScreen;
        var bounds=Screen.FromPoint(Cursor.Position).WorkingArea;
        float scale; using(var g=CreateGraphics()) scale=g.DpiX/96;
        Size=new Size(Math.Min((int)(1000*scale),(int)(bounds.Width*.94)),Math.Min((int)(860*scale),(int)(bounds.Height*.94)));
        MinimumSize=new Size(430,420);
        view.Dock=DockStyle.Fill;
        Controls.Add(view);
        Shown+=Start;
        FormClosing+=Guard;
    }
    async void Guard(object sender, FormClosingEventArgs e){
        if(allowClose || view.CoreWebView2==null || e.CloseReason!=CloseReason.UserClosing) return;
        e.Cancel=true;
        if(closing) return;
        closing=true;
        try {
            await view.CoreWebView2.ExecuteScriptAsync("window.flushSlopFiles?.()");
            for(int i=0;i<60;i++){
                if(await view.CoreWebView2.ExecuteScriptAsync("!!window.slopPending")!="true") break;
                await Task.Delay(80);
            }
            var status=await view.CoreWebView2.ExecuteScriptAsync("!!(window.slopPending || window.slopWriteError || window.slopDraftError)");
            if(status=="true" && MessageBox.Show(this,"Your latest changes may be unsaved. Close anyway?","Slop Sans",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes) return;
        } catch {}
        finally {closing=false;}
        allowClose=true; BeginInvoke(new Action(Close));
    }
    static void OpenExternal(string address){
        Uri uri;
        if(!Uri.TryCreate(address,UriKind.Absolute,out uri)||uri.Scheme!="https"||uri.Host==Host) return;
        try{Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});}catch{}
    }
    async void Start(object sender, EventArgs e){
        try {
#if TEST
            profile=Path.Combine(root,"..","TestProfile");
#endif
#if DISKTEST
            profile=Path.GetFullPath(Path.Combine(root,"..","disk-tests",Guid.NewGuid().ToString("N"),"profile"));
#endif
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            var chrome=new System.Windows.Forms.Timer(); chrome.Interval=600; chrome.Tick+=SyncChrome; chrome.Start();
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsWebMessageEnabled=true;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.PermissionRequested+=(s,a)=>{
                bool ours=false;
                try{ours=new Uri(a.Uri).Host==Host;}catch{}
                a.State=(ours&&a.PermissionKind==CoreWebView2PermissionKind.ClipboardRead)?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;
            };
            core.WebMessageReceived+=Files;
            FormClosed+=(s,a)=>{try{acpStop();}catch{}};
            await core.AddScriptToExecuteOnDocumentCreatedAsync("if (location.href === 'https://slopsans.example/index.html') window.slopDesktop=true;");
            core.SetVirtualHostNameToFolderMapping(Host,Path.Combine(root,"editor"),CoreWebView2HostResourceAccessKind.Deny);
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested+=(s,a)=>{
                Uri u=new Uri(a.Request.Uri);
                if((u.Scheme=="https"||u.Scheme=="http") && u.Host!=Host)
                    a.Response=env.CreateWebResourceResponse(null,403,"Offline","");
            };
            core.NewWindowRequested+=(s,a)=>{a.Handled=true;if(a.IsUserInitiated)OpenExternal(a.Uri);};
            core.NavigationStarting+=(s,a)=>{
                var url=new Uri(a.Uri);
                if(url.Scheme!="https" || url.Host!=Host){
                    a.Cancel=true;
                    if(a.IsUserInitiated)OpenExternal(a.Uri);
                } else if(url.AbsolutePath.EndsWith("/")){
                    a.Cancel=true;
                    BeginInvoke(new Action(()=>core.Navigate(url.GetLeftPart(UriPartial.Path)+"index.html")));
                }
            };
            core.DownloadStarting+=Save;
            core.DocumentTitleChanged+=(s,a)=>{Text=String.IsNullOrEmpty(core.DocumentTitle)?"Slop Sans":core.DocumentTitle;};
            core.NavigationCompleted+=async (s,a)=>{
                if(a.IsSuccess && core.Source.Contains("/benchmarks/"))
                    await core.ExecuteScriptAsync("let link=document.createElement('a');link.href='/index.html';link.textContent='← Back to Slop Sans';document.body.prepend(link);");
            };
            view.ZoomFactor=1.25;
            core.Navigate(Home);
            try{ agentStartIfEnabled(); }catch{}
            view.Focus();
#if TEST
            await Test(core);
#endif
        } catch(Exception ex){
#if TEST
            Log(ex.ToString());
#else
            if(!IsDisposed) MessageBox.Show(this,ex.Message,"Slop Sans couldn't start",MessageBoxButtons.OK,MessageBoxIcon.Error);
#endif
            allowClose=true;Close();
        }
    }
    void Save(object sender, CoreWebView2DownloadStartingEventArgs args){
        var deferral=args.GetDeferral();
        args.Handled=true;
        BeginInvoke(new Action(()=>{
            try {
#if TEST
                args.ResultFilePath=Path.GetFullPath(Path.Combine(root,"..","export.txt"));
#else
                using(var box=new SaveFileDialog()){
                    box.FileName=Path.GetFileName(args.ResultFilePath);
                    box.DefaultExt=Path.GetExtension(box.FileName).TrimStart('.');
                    box.Filter="."+box.DefaultExt+" files|*."+box.DefaultExt+"|All files|*.*";
                    box.InitialDirectory=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                    box.RestoreDirectory=true;
                    if(box.ShowDialog(this)==DialogResult.OK) args.ResultFilePath=box.FileName;
                    else args.Cancel=true;
                }
#endif
            } finally {deferral.Complete();}
        }));
    }
}

