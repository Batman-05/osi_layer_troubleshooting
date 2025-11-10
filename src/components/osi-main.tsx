import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronRight, Search, Filter, Info } from "lucide-react";

const LAYERS = [
  {
    number: 7,
    name: "Application",
    ownership: "App / Service Teams",
    supportLevel: "Inform / Handoff",
    color: "bg-purple-100",
    summary: "User-facing protocols & app logic (HTTP/S, DNS name resolution behavior, REST/GraphQL, auth flows).",
    whenToEscalate: [
      "Network path looks healthy (L1–L4) yet errors persist.",
      "Server returns 4xx/5xx or long server think-time.",
      "TLS handshake completes but app errors after request is processed.",
    ],
    quickChecks: [
      "Capture HTTP timings (DNS, connect, TLS, TTFB).",
      "Check server logs/APM for exceptions and latency hot spots.",
      "Validate certificates, trust chains, and SNI.",
    ],
    tools: ["curl -v", "browser dev tools", "APM (e.g., New Relic)", "Server logs"],
  },
  {
    number: 6,
    name: "Presentation",
    ownership: "App / Service Teams",
    supportLevel: "Inform / Handoff",
    color: "bg-purple-100",
    summary: "Data formats & encryption (TLS, JSON/Protobuf, compression).",
    whenToEscalate: [
      "Content negotiation/coding errors.",
      "TLS version/cipher mismatches across environments.",
    ],
    quickChecks: ["openssl s_client", "Inspect Content-Encoding/Type headers"],
    tools: ["openssl", "curl --http1.1/--http2", "Wireshark (TLS handshake only)"]
  },
  {
    number: 5,
    name: "Session",
    ownership: "App / Service Teams",
    supportLevel: "Inform / Handoff",
    color: "bg-purple-100",
    summary: "Conversations & state (cookies, JWTs, sticky sessions).",
    whenToEscalate: ["Session stickiness causing cross-node state issues.", "Auth redirects/SSO loops."],
    quickChecks: ["Check cookie domain/path/secure flags", "LB stickiness policy"],
    tools: ["Browser dev tools", "IdP logs", "Load balancer logs"]
  },
  {
    number: 4,
    name: "Transport",
    ownership: "Networking (assist app)",
    supportLevel: "Troubleshoot / Own",
    color: "bg-blue-100",
    summary: "End-to-end port reachability, TCP/UDP behavior, firewalls & LBs.",
    quickChecks: [
      "Is the port open from source to destination? (test-netconnection, nc, nmap)",
      "TCP handshake complete? SYN → SYN/ACK → ACK (watch for RST).",
      "Firewall rule present? Check hit counters and logs.",
      "LB health checks passing? Backend pool status?",
      "UDP specifics: is there state/timeouts or NAT traversal in play?",
    ],
    tools: ["tcpdump/Wireshark", "nmap", "test-netconnection / tnc", "ss/netstat", "Firewall & LB logs"],
    runbooks: [
      {
        title: "Port Blocked / Reset",
        steps: [
          "Validate destination listening (ss -ltn / Get-NetTCPConnection).",
          "Trace firewall path; verify rules, zones, and object groups.",
          "Check session/connection tables for exhaustion or timeouts.",
          "Re-test with/without LB/NAT to isolate device.",
        ],
      },
      {
        title: "Slow File Transfers",
        steps: [
          "Check MSS/MTU & PMTUD black-hole (DF bit, ICMP blocked).",
          "Look for out-of-order/dup ACKs and retransmissions.",
          "Validate QoS/traffic shaping; test across WAN paths.",
        ],
      },
    ],
  },
  {
    number: 3,
    name: "Network",
    ownership: "Networking",
    supportLevel: "Troubleshoot / Own",
    color: "bg-blue-100",
    summary: "IP addressing, routing, ACLs, NAT, DHCP, DNS forwarders (reachability).",
    quickChecks: [
      "Correct IP, mask, gateway? DHCP lease valid?",
      "Routing tables/adjacencies healthy (OSPF/BGP/ECMP)?",
      "ACL/NAT rules correct; hit counters increasing?",
      "MTU consistent across path; check fragmentation/ICMP filtering.",
      "DNS forwarders reachable; NXDOMAIN vs timeout (L7 owns records).",
    ],
    tools: ["ping/traceroute", "show ip route / Get-NetRoute", "Flow logs/NetFlow/sFlow", "DNS dig/nslookup"],
  },
  {
    number: 2,
    name: "Data Link",
    ownership: "Networking",
    supportLevel: "Troubleshoot / Own",
    color: "bg-blue-100",
    summary: "Switching domains: VLANs, trunks, STP, MAC tables, port-security.",
    quickChecks: [
      "Access/trunk mode correct; allowed VLANs include target?",
      "STP state (forwarding/blocking); topology changes/flaps?",
      "MAC address present on expected port/VLAN?",
      "Port-security violations or err-disable events?",
    ],
    tools: ["show mac address-table", "show spanning-tree", "LLDP/CDP neighbors", "Switch logs"],
  },
  {
    number: 1,
    name: "Physical",
    ownership: "Networking",
    supportLevel: "Troubleshoot / Own",
    color: "bg-blue-100",
    summary: "Cabling, optics, power, RF, interface counters & errors.",
    quickChecks: [
      "Link LEDs, interface up/down & speed/duplex match.",
      "CRC/FCS errors, input drops, late collisions.",
      "SFP/SFP+ DOM levels, cable length/spec.",
      "Wi‑Fi RSSI/SNR & retries (if wireless).",
    ],
    tools: ["Cable tester/OTDR", "show interface counters", "Transceiver DOM", "Wi-Fi controller stats"],
  },
].sort((a,b)=>b.number-a.number);

const OWNERSHIP_FILTERS = [
  { key: "all", label: "All" },
  { key: "Networking", label: "Networking" },
  { key: "App / Service Teams", label: "Application" },
  { key: "Networking (assist app)", label: "Transport (L4)" },
];

export default function OSI() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null as null | (typeof LAYERS)[number]);

  const filtered = useMemo(() => {
    return LAYERS.filter(l =>
      (filter === "all" || l.ownership === filter) &&
      (
        l.name.toLowerCase().includes(query.toLowerCase()) ||
        l.summary.toLowerCase().includes(query.toLowerCase()) ||
        l.quickChecks.some(c => c.toLowerCase().includes(query.toLowerCase())) ||
        l.tools.some(t => t.toLowerCase().includes(query.toLowerCase()))
      )
    );
  }, [query, filter]);

  return (
    <TooltipProvider>
      <div className="min-h-screen w-full p-6 md:p-10 bg-linear-to-b from-slate-50 to-white">
        <div className="max-w-6xl mx-auto">
          <header className="mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Interactive OSI Troubleshooting Explorer</h1>
              <p className="text-slate-600">Click a layer to see scope, ownership, quick checks, and runbooks. L5–L7 are application-owned; L4 is shared; L1–L3 are networking-owned.</p>
            </div>
            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative w-full md:w-72">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
                <Input placeholder="Search layers, tools, checks…" value={query} onChange={(e)=>setQuery(e.target.value)} className="pl-8" />
              </div>
              <div className="flex gap-2">
                {OWNERSHIP_FILTERS.map(f => (
                  <Button key={f.key} variant={filter===f.key?"default":"outline"} onClick={()=>setFilter(f.key)} className="whitespace-nowrap">
                    <Filter className="h-4 w-4 mr-1"/>{f.label}
                  </Button>
                ))}
              </div>
            </div>
          </header>

          {/* Ownership legend */}
          <div className="mb-4 flex flex-wrap gap-2">
            <Badge className="bg-blue-600">L1–L3 Networking</Badge>
            <Badge className="bg-blue-400">L4 Shared</Badge>
            <Badge className="bg-purple-600">L5–L7 Application</Badge>
          </div>

          {/* OSI Stacked Cards */}
          <div className="grid grid-cols-1 gap-3">
            {filtered.map(layer => (
              <Card key={layer.number} className={`transition hover:shadow-lg cursor-pointer ${layer.color} rounded-2xl`} onClick={()=>setSelected(layer)}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center h-12 w-12 rounded-xl bg-white shadow-inner text-slate-800 font-semibold">L{layer.number}</div>
                    <div>
                      <div className="text-lg font-semibold">{layer.name}</div>
                      <div className="text-sm text-slate-600">{layer.summary}</div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Badge variant="secondary">Owner: {layer.ownership}</Badge>
                        <Badge variant="secondary">Support: {layer.supportLevel}</Badge>
                      </div>
                    </div>
                  </div>
                  <Tooltip>
                    <TooltipTrigger>
                      <Button variant="ghost" className="rounded-full" aria-label="Open details">
                        <ChevronRight className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Open details & runbooks</TooltipContent>
                  </Tooltip>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Quick triage helper */}
          <Card className="mt-6 rounded-2xl">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <Info className="h-5 w-5" />
                <h2 className="text-lg font-semibold">Triage by Symptom</h2>
              </div>
              <div className="grid md:grid-cols-3 gap-4 text-sm">
                <div>
                  <h3 className="font-medium">Cannot Connect</h3>
                  <ul className="list-disc ml-5 mt-1 space-y-1">
                    <li>L1: link up? interface err-disabled?</li>
                    <li>L2: VLAN/trunk correct? STP blocking?</li>
                    <li>L3: IP/gateway/DHCP; route present?</li>
                    <li>L4: port open? firewall/LB allow? SYN/ACK?</li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-medium">Slow / Timeouts</h3>
                  <ul className="list-disc ml-5 mt-1 space-y-1">
                    <li>L1: errors/drops; Wi‑Fi SNR/retries</li>
                    <li>L3: MTU/PMTUD; asymmetric routing</li>
                    <li>L4: retransmits; LB health/affinity</li>
                    <li>L7: server think-time, DB latency</li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-medium">Intermittent</h3>
                  <ul className="list-disc ml-5 mt-1 space-y-1">
                    <li>STP topology changes, flapping links</li>
                    <li>DHCP lease conflicts; duplicate IPs</li>
                    <li>Firewall session timeouts; NAT pool exhaustion</li>
                    <li>App node failures; inconsistent stickiness</li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Details Dialog */}
        <Dialog open={!!selected} onOpenChange={() => setSelected(null)}>
          <DialogContent className="max-w-3xl">
            {selected && (
              <>
                <DialogHeader>
                  <DialogTitle>Layer {selected.number}: {selected.name}</DialogTitle>
                  <DialogDescription>
                    Owner: {selected.ownership} • Support: {selected.supportLevel}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <section>
                    <h4 className="font-medium">Summary</h4>
                    <p className="text-sm text-slate-700">{selected.summary}</p>
                  </section>
                  {selected.whenToEscalate && (
                    <section>
                      <h4 className="font-medium">When to Escalate (Handoff Criteria)</h4>
                      <ul className="list-disc ml-5 text-sm space-y-1">
                        {selected.whenToEscalate.map((w,i)=>(<li key={i}>{w}</li>))}
                      </ul>
                    </section>
                  )}
                  <section>
                    <h4 className="font-medium">Quick Checks</h4>
                    <ul className="list-disc ml-5 text-sm space-y-1">
                      {selected.quickChecks.map((c,i)=>(<li key={i}>{c}</li>))}
                    </ul>
                  </section>
                  <section>
                    <h4 className="font-medium">Tools & Commands</h4>
                    <div className="flex flex-wrap gap-2">
                      {selected.tools.map((t,i)=>(<Badge key={i} variant="secondary">{t}</Badge>))}
                    </div>
                  </section>
                  {selected.runbooks && selected.runbooks.length>0 && (
                    <section>
                      <h4 className="font-medium">Mini Runbooks</h4>
                      <div className="grid md:grid-cols-2 gap-3">
                        {selected.runbooks.map((rb:any, i:number)=> (
                          <Card key={i} className="rounded-xl">
                            <CardContent className="p-3">
                              <div className="font-medium mb-1">{rb.title}</div>
                              <ol className="list-decimal ml-5 text-sm space-y-1">
                                {rb.steps.map((s:string, j:number)=>(<li key={j}>{s}</li>))}
                              </ol>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}