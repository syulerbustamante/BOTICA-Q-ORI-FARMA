using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class QoriFarma
{
    private const string Host = "appassets.androidplatform.net";

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (var window = new Form())
        using (var view = new WebView2())
        {
            window.Text = "Q’ori Farma";
            window.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            window.StartPosition = FormStartPosition.CenterScreen;
            window.Size = new Size(1280, 850);
            window.MinimumSize = new Size(600, 500);
            window.Controls.Add(view);
            view.Dock = DockStyle.Fill;
            window.Shown += async delegate {
                try
                {
                    var profile = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        "QoriFarma", "Profile");
                    var environment = await CoreWebView2Environment.CreateAsync(null, profile);
                    if (window.IsDisposed) return;
                    await view.EnsureCoreWebView2Async(environment);
                    if (window.IsDisposed) return;
                    var browser = view.CoreWebView2;
                    browser.SetVirtualHostNameToFolderMapping(
                        Host, Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web"),
                        CoreWebView2HostResourceAccessKind.DenyCors);
                    browser.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs eventArgs) {
                        Uri destination;
                        if (!Uri.TryCreate(eventArgs.Uri, UriKind.Absolute, out destination))
                        {
                            eventArgs.Cancel = true;
                            return;
                        }
                        if (destination.Scheme == "https" && destination.Host == Host && destination.IsDefaultPort) return;
                        eventArgs.Cancel = true;
                        if (eventArgs.IsUserInitiated && destination.Scheme == "https") OpenExternal(destination);
                    };
                    browser.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs eventArgs) {
                        eventArgs.Handled = true;
                        Uri destination;
                        if (eventArgs.IsUserInitiated && Uri.TryCreate(eventArgs.Uri, UriKind.Absolute, out destination)
                            && destination.Scheme == "https") OpenExternal(destination);
                    };
                    browser.Navigate("https://" + Host + "/index.html");
                }
                catch (WebView2RuntimeNotFoundException)
                {
                    if (MessageBox.Show(window, "Instala Microsoft Edge WebView2 Runtime para abrir Q’ori Farma. ¿Abrir la página oficial?",
                        "Q’ori Farma", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                        OpenExternal(new Uri("https://developer.microsoft.com/microsoft-edge/webview2/"));
                    window.Close();
                }
                catch (Exception error)
                {
                    if (window.IsDisposed) return;
                    MessageBox.Show(window, "No se pudo abrir Q’ori Farma.\n\n" + error.Message,
                        "Q’ori Farma", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    window.Close();
                }
            };
            Application.Run(window);
        }
    }

    private static void OpenExternal(Uri uri)
    {
        try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
        catch (System.ComponentModel.Win32Exception) { }
    }
}
