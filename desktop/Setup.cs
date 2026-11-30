using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class Setup
{
    private static readonly string LocalRoot = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "QoriFarma");
    private static readonly string AppPath = Path.Combine(LocalRoot, "App");
    private static readonly string DesktopShortcut = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Qori Farma.lnk");
    private static readonly string MenuShortcut = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Qori Farma.lnk");
    private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\QoriFarma";

    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            if (args.Length == 1 && args[0] == "--verify")
            {
                using (var archive = ReadPayload())
                {
                    foreach (var name in new[] { "QoriFarma.exe", "WebView2Loader.dll", "web/index.html" })
                        if (archive.GetEntry(name) == null) return 1;
                }
                return 0;
            }
            if (args.Length == 2 && args[0] == "--remove")
            {
                RemoveInstallation(int.Parse(args[1]));
                return 0;
            }
            if (args.Length == 1 && args[0] == "--uninstall")
            {
                if (Confirm("¿Desinstalar Q’ori Farma de esta PC?"))
                {
                    var helper = Path.Combine(Path.GetTempPath(), "QoriFarma-" + Guid.NewGuid().ToString("N") + ".exe");
                    File.Copy(Application.ExecutablePath, helper);
                    Process.Start(helper, "--remove " + Process.GetCurrentProcess().Id);
                }
                return 0;
            }
            if (!Confirm("¿Instalar Q’ori Farma para tu usuario de Windows?")) return 0;
            Install();
            if (Confirm("Q’ori Farma se instaló correctamente. ¿Abrir ahora?"))
                Process.Start(Path.Combine(AppPath, "QoriFarma.exe"));
            return 0;
        }
        catch (Exception error)
        {
            if (args.Length == 1 && args[0] == "--verify") return 1;
            MessageBox.Show(error.Message, "Q’ori Farma", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static ZipArchive ReadPayload()
    {
        return new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("QoriFarma.payload"), ZipArchiveMode.Read);
    }

    private static bool Confirm(string message)
    {
        return MessageBox.Show(message, "Q’ori Farma", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes;
    }

    private static void Install()
    {
        EnsureAppClosed();
        Directory.CreateDirectory(LocalRoot);
        var staging = Path.Combine(LocalRoot, "Install-" + Guid.NewGuid().ToString("N"));
        var previous = staging + "-previous";
        Directory.CreateDirectory(staging);
        try
        {
            using (var archive = ReadPayload()) archive.ExtractToDirectory(staging);
            File.Copy(Application.ExecutablePath, Path.Combine(staging, "Desinstalar.exe"));
            if (Directory.Exists(AppPath)) Directory.Move(AppPath, previous);
            try { Directory.Move(staging, AppPath); }
            catch
            {
                if (Directory.Exists(previous)) Directory.Move(previous, AppPath);
                throw;
            }
            if (Directory.Exists(previous)) Directory.Delete(previous, true);
        }
        finally
        {
            if (Directory.Exists(staging)) Directory.Delete(staging, true);
        }
        WriteShortcut(DesktopShortcut);
        WriteShortcut(MenuShortcut);
        using (var key = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            key.SetValue("DisplayName", "Q’ori Farma");
            key.SetValue("DisplayVersion", "1.0.0");
            key.SetValue("InstallLocation", AppPath);
            key.SetValue("DisplayIcon", Path.Combine(AppPath, "QoriFarma.exe"));
            key.SetValue("UninstallString", "\"" + Path.Combine(AppPath, "Desinstalar.exe") + "\" --uninstall");
            key.SetValue("NoModify", 1);
            key.SetValue("NoRepair", 1);
        }
    }

    private static void WriteShortcut(string path)
    {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic shortcut = shell.CreateShortcut(path);
        shortcut.TargetPath = Path.Combine(AppPath, "QoriFarma.exe");
        shortcut.WorkingDirectory = AppPath;
        shortcut.Save();
    }

    private static void RemoveInstallation(int parentId)
    {
        EnsureAppClosed();
        try { using (var parent = Process.GetProcessById(parentId)) parent.WaitForExit(10000); }
        catch (ArgumentException) { }
        if (Directory.Exists(AppPath)) Directory.Delete(AppPath, true);
        File.Delete(DesktopShortcut);
        File.Delete(MenuShortcut);
        Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
        MessageBox.Show("Q’ori Farma se desinstaló.", "Q’ori Farma", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    private static void EnsureAppClosed()
    {
        var running = Process.GetProcessesByName("QoriFarma");
        foreach (var process in running) process.Dispose();
        if (running.Length > 0) throw new InvalidOperationException("Cierra Q’ori Farma antes de continuar.");
    }
}
