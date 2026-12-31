using System;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Text.RegularExpressions;

// Loaded beside the distributed executable so its own Settings, DLL loader,
// model selection, CUDA and embedded Hex paths are exercised unchanged.
class VoiceProbe {
    static int Main() {
        int stage = 1;
        try {
            var asm = Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"GenesisVoice.exe"));
            var settings = asm.GetType("Genesis.Settings",true);
            settings.GetMethod("Isolate").Invoke(null,null);
            var options = settings.GetMethod("Read").Invoke(null,null);
            stage = 2;
            var talk = asm.GetType("Genesis.Magpie",true);
            var hear = asm.GetType("Genesis.HexEngine",true);
            using (var tts = (IDisposable)Activator.CreateInstance(talk,new object[]{options}))
            using (var asr = (IDisposable)Activator.CreateInstance(hear,true)) {
                for(int i=0;i<3;i++) {
                    using (var audio = new MemoryStream()) {
                        Action<byte[]> emit = delegate(byte[] block) { audio.Write(block,0,block.Length); };
                        stage=3;
                        talk.GetMethod("Speak").Invoke(tts,new object[]{"Bom dia. Hoje vamos testar a voz do computador.",emit,CancellationToken.None});
                        if (audio.Length<4410) continue;
                        stage=4;
                        var source=audio.ToArray();
                        var samples=new short[source.Length/2];
                        Buffer.BlockCopy(source,0,samples,0,source.Length);
                        var mono=new short[(int)(samples.Length*16000L/22050)+8000];
                        for(int n=0;n<mono.Length-8000;n++) {
                            double x=n*22050.0/16000; int j=(int)x;
                            mono[n]=(short)(samples[j]+(samples[Math.Min(j+1,samples.Length-1)]-samples[j])*(x-j));
                        }
                        var pcm=new byte[mono.Length*2];
                        Buffer.BlockCopy(mono,0,pcm,0,pcm.Length);
                        var words=(string)hear.GetMethod("Transcribe").Invoke(asr,new object[]{pcm,CancellationToken.None});
                        if (Regex.IsMatch(words,@"\b(computador|testar|voz|hoje)\b",RegexOptions.IgnoreCase)) return 0;
                        stage=5;
                    }
                }
            }
        } catch { }
        return stage;
    }
}
