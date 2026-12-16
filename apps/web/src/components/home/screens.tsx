/** "Your screen, their screen": three line drawings, animated only when motion is allowed. */
export function Screens() {
  return (
    <section className="p-[130px_0]">
      <div className="w flex flex-col gap-[56px]">
        <h2 className="h2">
          Your Screen, Their Screen.
          <br />
          <span>Kept Apart on Purpose.</span>
        </h2>
        <div className="grid [border-top:1px_solid_rgba(241,236,246,.10)] md:grid-cols-3">
          <div className="p-[32px_28px_8px_0] flex flex-col gap-[14px]">
            <svg viewBox="0 0 220 140" width="100%" height="180" aria-hidden="true">
              <rect
                x="40"
                y="14"
                width="140"
                height="92"
                rx="8"
                stroke="rgba(241,236,246,.35)"
                strokeWidth="1"
                fill="none"
              />
              <text className="cnt font-serif text-[15px]" x="56" y="42" fill="#f2b89a">
                60 × 35% = 21
              </text>
              <path
                className="dr"
                pathLength="1"
                d="M56 62h70"
                stroke="rgba(241,236,246,.35)"
                strokeWidth="1"
                fill="none"
              />
              <path
                className="dr d2s"
                pathLength="1"
                d="M56 74h90"
                stroke="rgba(241,236,246,.35)"
                strokeWidth="1"
                fill="none"
              />
              <path
                className="dr d3s"
                pathLength="1"
                d="M56 86h56"
                stroke="rgba(241,236,246,.35)"
                strokeWidth="1"
                fill="none"
              />
              <path d="M90 106v18M70 124h80" stroke="rgba(241,236,246,.35)" strokeWidth="1" fill="none" />
              <circle className="pul" cx="160" cy="84" r="8" stroke="#f2b89a" strokeWidth="1.4" fill="none" />
            </svg>
            <h3 className="m-[8px_0_0] text-[19px] font-semibold tracking-[-0.02em]">Their Screen</h3>
            <p className="m-0 text-[15px] leading-[1.6] text-[#9a96aa]">
              The notetaker&apos;s camera shows the prospect only their own numbers. Your offers, prices and
              coaching stay with you.
            </p>
          </div>
          <div className="p-[32px_28px_8px_0] flex flex-col gap-[14px] md:[border-left:1px_solid_rgba(241,236,246,.10)] md:pl-[28px]">
            <svg viewBox="0 0 220 140" width="100%" height="180" aria-hidden="true">
              <rect
                x="70"
                y="8"
                width="96"
                height="120"
                rx="6"
                stroke="rgba(241,236,246,.35)"
                strokeWidth="1"
                fill="none"
              />
              <g className="slip">
                <rect
                  x="58"
                  y="16"
                  width="96"
                  height="120"
                  rx="6"
                  fill="#0e0f1c"
                  stroke="rgba(241,236,246,.45)"
                />
                <path
                  className="dr"
                  pathLength="1"
                  d="M72 38h60"
                  stroke="#f2b89a"
                  strokeWidth="1.4"
                  fill="none"
                />
                <path
                  className="dr d2s"
                  pathLength="1"
                  d="M72 52h44"
                  stroke="#f2b89a"
                  strokeWidth="1.4"
                  fill="none"
                />
                <path
                  className="dr d3s"
                  pathLength="1"
                  d="M72 76h66"
                  stroke="rgba(241,236,246,.35)"
                  strokeWidth="1"
                  fill="none"
                />
                <path
                  className="dr d4s"
                  pathLength="1"
                  d="M72 88h52"
                  stroke="rgba(241,236,246,.35)"
                  strokeWidth="1"
                  fill="none"
                />
                <path
                  className="dr d5s"
                  pathLength="1"
                  d="M72 100h60"
                  stroke="rgba(241,236,246,.35)"
                  strokeWidth="1"
                  fill="none"
                />
              </g>
            </svg>
            <h3 className="m-[8px_0_0] text-[19px] font-semibold tracking-[-0.02em]">The CRM Note</h3>
            <p className="m-0 text-[15px] leading-[1.6] text-[#9a96aa]">
              Goal, numbers, best offer and next step land on the contact in your CRM, written for the next
              person who opens it.
            </p>
          </div>
          <div className="p-[32px_28px_8px_0] flex flex-col gap-[14px] md:[border-left:1px_solid_rgba(241,236,246,.10)] md:pl-[28px]">
            <svg viewBox="20 8 192 124" width="100%" height="180" aria-hidden="true">
              {/* Three reps share one playbook card: services on the left, prices on the right, one suggested. */}
              {[34, 70, 106].map((y, i) => (
                <g key={y}>
                  <circle cx="34" cy={y} r="9" stroke="rgba(241,236,246,.35)" strokeWidth="1" fill="none" />
                  <path
                    className={i === 0 ? "dr" : i === 1 ? "dr d2s" : "dr d3s"}
                    pathLength="1"
                    d={`M43 ${y}C68 ${y} 68 70 92 70`}
                    stroke="rgba(241,236,246,.35)"
                    strokeWidth="1"
                    fill="none"
                  />
                </g>
              ))}
              <rect
                x="92"
                y="14"
                width="116"
                height="112"
                rx="8"
                stroke="rgba(241,236,246,.35)"
                strokeWidth="1"
                fill="none"
              />
              <path d="M106 32h48" stroke="rgba(241,236,246,.6)" strokeWidth="1.4" fill="none" />
              <path d="M106 58h50M180 58h14" stroke="rgba(241,236,246,.35)" strokeWidth="1" fill="none" />
              <path className="dr d4s" pathLength="1" d="M106 80h58" stroke="#f2b89a" strokeWidth="1.4" fill="none" />
              <path className="dr d4s" pathLength="1" d="M180 80h14" stroke="#f2b89a" strokeWidth="1.4" fill="none" />
              <path d="M106 102h40M180 102h14" stroke="rgba(241,236,246,.35)" strokeWidth="1" fill="none" />
            </svg>
            <h3 className="m-[8px_0_0] text-[19px] font-semibold tracking-[-0.02em]">One Playbook</h3>
            <p className="m-0 text-[15px] leading-[1.6] text-[#9a96aa]">
              Your services, prices and questions, shared by every rep. prepwon only suggests what you
              actually sell.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
