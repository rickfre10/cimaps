using System.Globalization;
using System.Text;

namespace ModernCSL
{
    /// <summary>Escritor JSON mínimo (sem dependências, compatível com .NET 3.5).</summary>
    public class Json
    {
        private readonly StringBuilder sb = new StringBuilder(1 << 20);
        private bool needComma;

        public override string ToString() { return sb.ToString(); }

        private void Sep()
        {
            if (needComma) sb.Append(',');
            needComma = false;
        }

        public Json Obj() { Sep(); sb.Append('{'); return this; }
        public Json EndObj() { sb.Append('}'); needComma = true; return this; }
        public Json Arr() { Sep(); sb.Append('['); return this; }
        public Json EndArr() { sb.Append(']'); needComma = true; return this; }

        public Json Key(string k)
        {
            Sep();
            Str(k);
            sb.Append(':');
            needComma = false;
            return this;
        }

        public Json Val(string s) { Sep(); if (s == null) sb.Append("null"); else Str(s); needComma = true; return this; }
        public Json Val(long v) { Sep(); sb.Append(v.ToString(CultureInfo.InvariantCulture)); needComma = true; return this; }
        public Json Val(bool v) { Sep(); sb.Append(v ? "true" : "false"); needComma = true; return this; }
        public Json Val(float v)
        {
            Sep();
            if (float.IsNaN(v) || float.IsInfinity(v)) sb.Append('0');
            else sb.Append(System.Math.Round(v, 1).ToString("0.#", CultureInfo.InvariantCulture));
            needComma = true;
            return this;
        }

        public Json Prop(string k, string v) { return Key(k).Val(v); }
        public Json Prop(string k, long v) { return Key(k).Val(v); }
        public Json Prop(string k, bool v) { return Key(k).Val(v); }
        public Json Prop(string k, float v) { return Key(k).Val(v); }

        private void Str(string s)
        {
            sb.Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
        }
    }
}
