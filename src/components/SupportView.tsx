import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";

const FAQS = [
  {
    q: "Do I need coding knowledge to install my downloaded bot?",
    a: "No coding is needed. Place the downloaded .mq5 file inside MT5's MQL5\\Experts folder (or .mq4 in MT4's MQL4\\Experts folder), open MetaEditor with F4, and press F7 to compile it into a runnable Expert Advisor.",
  },
  {
    q: "What is the difference between .mq5, .mq4, and .set files?",
    a: ".mq5 is the source file for MetaTrader 5, .mq4 is the source file for MetaTrader 4, and .set is a preset file containing your bot's input parameter defaults so you can load them quickly on any chart.",
  },
  {
    q: "Should I run the bot on a demo account first?",
    a: "Yes. Always run Strategy Tester (Ctrl+R) and forward-test on a demo account with your exact broker symbol (for example XAUUSD or EURUSD.m) to confirm spreads, lot sizing, and stop levels before trading live.",
  },
  {
    q: "Can I edit a bot after generating it?",
    a: "Yes. You can either use the Modify This Bot box right underneath the code viewer to request changes in plain English, or click Edit Rules to reopen the 4-step configurator.",
  },
];

export function SupportView() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !message.trim()) return;
    setSubmitted(true);
    setName("");
    setEmail("");
    setMessage("");
  }

  return (
    <div className="space-y-6 max-w-[880px]">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Support & Help
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Quick answers about building, compiling, and running Expert Advisors in MetaTrader 5 and
          MetaTrader 4.
        </p>
      </div>

      {/* FAQ Accordion */}
      <section className="bg-white border border-slate-200/90 rounded-lg divide-y divide-slate-200">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/70 transition-colors"
              >
                <span className="text-sm font-semibold text-slate-900">{item.q}</span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-sm leading-relaxed text-slate-600">{item.a}</div>
              )}
            </div>
          );
        })}
      </section>

      {/* Contact Form */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">Contact Us</h2>

        {submitted ? (
          <div className="flex items-start gap-3 p-4 rounded-md bg-green-50 border border-green-200 text-green-900 text-sm">
            <CheckCircle2 className="w-5 h-5 text-[#45A852] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Message saved locally</p>
              <p className="text-xs text-green-800 mt-0.5">
                Thank you for reaching out. Your note has been recorded in this session.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
            <div>
              <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Name
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700 mb-1">
                Question or Strategy Help
              </label>
              <textarea
                id="contact-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what you're trying to build or install in MT4 / MT5..."
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold text-white bg-[#2572B8] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
            >
              Send Message
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
