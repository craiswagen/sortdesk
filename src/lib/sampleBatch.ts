/**
 * Generates a realistic batch of genuine RFC-5322 .eml files with real PDF, CSV, SVG,
 * and plain-text attachments (plus an inline Outlook signature logo) so users can test
 * automatic company extraction, deduplication, previewing, and ZIP export immediately.
 */

function escapePdfText(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Builds a valid, spec-compliant PDF 1.4 document with proper byte-offset xref table
 * so it previews cleanly in any browser PDF viewer and Adobe Acrobat.
 */
function buildMinimalPdf(title: string, lines: string[]): Uint8Array {
  const streamCommands = [
    'BT',
    '/F2 18 Tf',
    '54 742 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 10 Tf',
    '0 -26 Td',
    ...lines.flatMap((line) => [`(${escapePdfText(line)}) Tj`, '0 -16 Td']),
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamCommands.length} >>\nstream\n${streamCommands}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = header;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(body.length);
    body += obj;
  }

  const xrefStart = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.match(/.{1,76}/g)?.join('\r\n') || b64;
}

// Tiny valid 1x1 blue PNG for simulating an Outlook inline signature logo
const TINY_SIGNATURE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0x28, 0x61, 0xd0, 0x00,
  0x00, 0x01, 0x04, 0x00, 0x82, 0x0d, 0x56, 0x3b, 0x31, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

interface SampleAttachmentSpec {
  filename: string;
  mimeType: string;
  content: Uint8Array;
  inline?: boolean;
  contentId?: string;
}

interface SampleEmailSpec {
  fileName: string;
  from: string;
  to: string;
  date: string;
  subject: string;
  body: string;
  attachments: SampleAttachmentSpec[];
}

function buildEmlFile(spec: SampleEmailSpec): File {
  const boundary = `----=_SortdeskPart_${Math.random().toString(36).slice(2, 10)}`;
  const parts: string[] = [
    `From: ${spec.from}`,
    `To: ${spec.to}`,
    `Date: ${spec.date}`,
    `Subject: ${spec.subject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    spec.body,
    '',
  ];

  for (const att of spec.attachments) {
    parts.push(`--${boundary}`);
    parts.push(`Content-Type: ${att.mimeType}; name="${att.filename}"`);
    parts.push('Content-Transfer-Encoding: base64');
    if (att.inline) {
      parts.push(`Content-Disposition: inline; filename="${att.filename}"`);
      if (att.contentId) {
        parts.push(`Content-ID: <${att.contentId}>`);
      }
    } else {
      parts.push(`Content-Disposition: attachment; filename="${att.filename}"`);
    }
    parts.push('');
    parts.push(bytesToBase64(att.content));
    parts.push('');
  }

  parts.push(`--${boundary}--`);
  const emlContent = parts.join('\r\n');
  return new File([emlContent], spec.fileName, { type: 'message/rfc822' });
}

export function generateSampleEmailBatch(): File[] {
  const enc = new TextEncoder();

  const specs: SampleEmailSpec[] = [
    {
      fileName: 'Meridian_Freight_INV_4821.eml',
      from: 'Hannah Morales <billing@meridianfreight.com>',
      to: 'accounts@northstar-ops.com',
      date: 'Thu, 12 Mar 2026 09:42:00 -0800',
      subject: 'Invoice #MF-4821 — Pacific Port Drayage & Customs',
      body: 'Hi team,\n\nPlease find attached Invoice #MF-4821 and the itemized container manifest for Shipment 9920.\n\nBest,\nHannah Morales\nMeridian Freight',
      attachments: [
        {
          filename: 'Invoice_MF-4821.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Meridian Freight — Invoice #MF-4821', [
            'Issue Date: March 12, 2026   |   Due Date: April 11, 2026',
            'Bill To: Operations Accounts Payable',
            '-----------------------------------------------------------------',
            '1. Container Drayage (Oakland Terminal -> Warehouse B)   $2,450.00',
            '2. Customs Brokerage Clearance Fee                         $385.00',
            '3. Chassis Split & Fuel Surcharge                          $215.00',
            '-----------------------------------------------------------------',
            'Total Balance Due:                                       $3,050.00',
          ]),
        },
        {
          filename: 'Container_Manifest_9920.csv',
          mimeType: 'text/csv',
          content: enc.encode(
            'ContainerID,SealNumber,WeightKg,Terminal,Status,ClearedDate\nMSKU-482190,SL-99201,18420,Oakland-T4,Cleared,2026-03-11\nMSKU-482204,SL-99202,16910,Oakland-T4,Cleared,2026-03-11\nCMAU-771042,SL-99203,14280,Oakland-T4,Delivered,2026-03-12\n'
          ),
        },
        {
          filename: 'image001.png',
          mimeType: 'image/png',
          content: TINY_SIGNATURE_PNG,
          inline: true,
          contentId: 'image001.png@01DA7C21',
        },
      ],
    },
    {
      fileName: 'Meridian_Freight_Monthly_Statement.eml',
      from: 'Meridian Freight Accounts <ar@meridianfreight.com>',
      to: 'accounts@northstar-ops.com',
      date: 'Fri, 13 Mar 2026 14:15:00 -0800',
      subject: 'March 2026 Account Statement — Meridian Freight',
      body: 'Attached is your updated account statement through March 13, 2026.',
      attachments: [
        {
          filename: 'Statement.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Meridian Freight — Statement of Account', [
            'Period: March 1 - March 13, 2026',
            'Account ID: MF-AC-7740',
            'Open Invoices: 2   |   Current Balance: $5,420.00',
            'All shipments cleared within SLA window.',
          ]),
        },
      ],
    },
    {
      fileName: 'Meridian_Freight_Revised_Statement.eml',
      from: 'Hannah Morales <billing@meridianfreight.com>',
      to: 'accounts@northstar-ops.com',
      date: 'Mon, 16 Mar 2026 08:10:00 -0800',
      subject: 'Updated Statement with Credit Memo Applied',
      body: 'Sharing the revised Statement.pdf reflecting Credit Memo CM-118.',
      attachments: [
        {
          filename: 'Statement.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Meridian Freight — Revised Statement (CM-118)', [
            'Revision Date: March 16, 2026',
            'Credit Memo Applied: -$240.00 (Detention Waiver)',
            'Updated Balance Due: $5,180.00',
          ]),
        },
      ],
    },
    {
      fileName: 'Kestrel_Legal_MSA_Redlines.eml',
      from: 'David Park <dpark@kestrellegal.com>',
      to: 'legal@northstar-ops.com',
      date: 'Wed, 11 Mar 2026 16:28:00 -0800',
      subject: 'Executed Master Services Agreement & Engagement Summary',
      body: 'Attached please find the countersigned MSA PDF and our Q1 billing memo.',
      attachments: [
        {
          filename: 'Countersigned_MSA_2026.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Kestrel Legal LLP — Master Services Agreement', [
            'Effective Date: March 11, 2026',
            'Matter Reference: KL-2026-0194 (Commercial Supply Counsel)',
            'Executed by both parties with Exhibit A Fee Schedule attached.',
          ]),
        },
        {
          filename: 'Q1_Legal_Summary_Notes.txt',
          mimeType: 'text/plain',
          content: enc.encode(
            'KESTREL LEGAL LLP — Q1 MATTER SUMMARY\n=====================================\nMatter: Vendor MSA Renewal & Indemnification Review\nLead Counsel: David Park\nHours Logged: 14.5 hrs\nStatus: Countersigned & Archived\n'
          ),
        },
      ],
    },
    {
      fileName: 'Vanguard_Industrial_Spec_Pack.eml',
      from: 'Elena Vance <evance@vanguard-industrial.co.uk>',
      to: 'procurement@northstar-ops.com',
      date: 'Tue, 10 Mar 2026 11:05:00 +0000',
      subject: 'Valve Assembly BOM & Layout Drawing — PO #88412',
      body: 'Please review the attached assembly schematic and parts breakdown CSV ahead of fabrication.',
      attachments: [
        {
          filename: 'PO_88412_Parts_BOM.csv',
          mimeType: 'text/csv',
          content: enc.encode(
            'PartNumber,Description,Material,Qty,UnitPriceUSD\nVI-401,Flange Housing 4in,316 Stainless,24,148.50\nVI-409,PTFE Seat Ring,Virgin PTFE,48,19.25\nVI-422,Actuator Mounting Bracket,Anodized Alloy,24,62.00\n'
          ),
        },
        {
          filename: 'Valve_Assembly_Diagram.svg',
          mimeType: 'image/svg+xml',
          content: enc.encode(
            `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#f8fafc"/><rect x="32" y="32" width="576" height="296" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/><text x="56" y="72" font-family="sans-serif" font-size="16" font-weight="600" fill="#0f172a">Vanguard Industrial — Valve Assembly VI-401 (Rev C)</text><line x1="56" y1="90" x2="584" y2="90" stroke="#e2e8f0"/><rect x="110" y="150" width="120" height="80" fill="#eff6ff" stroke="#1d4ed8" stroke-width="2"/><circle cx="320" cy="190" r="54" fill="#f1f5f9" stroke="#0f172a" stroke-width="2"/><rect x="410" y="150" width="120" height="80" fill="#eff6ff" stroke="#1d4ed8" stroke-width="2"/><line x1="230" y1="190" x2="266" y2="190" stroke="#0f172a" stroke-width="2"/><line x1="374" y1="190" x2="410" y2="190" stroke="#0f172a" stroke-width="2"/><text x="142" y="195" font-family="monospace" font-size="12" fill="#1e3a8a">INLET 4"</text><text x="292" y="195" font-family="monospace" font-size="12" fill="#0f172a">CORE VI</text><text x="436" y="195" font-family="monospace" font-size="12" fill="#1e3a8a">OUTLET 4"</text></svg>`
          ),
        },
      ],
    },
    {
      fileName: 'Solstice_Energy_Compliance_Audit.eml',
      from: 'Nadia Okafor <nokafor@solsticeenergy.com>',
      to: 'facilities@northstar-ops.com',
      date: 'Thu, 05 Mar 2026 13:20:00 -0800',
      subject: 'Q1 Solar Telemetry & Renewable Energy Credit Certificate',
      body: 'Sharing your Q1 REC certificate and monthly generation ledger.',
      attachments: [
        {
          filename: 'REC_Certificate_Q1_2026.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Solstice Energy — Renewable Energy Certificate', [
            'Facility: Building C Rooftop Array (420 kW)',
            'Verified Generation: 118.4 MWh (Jan - Mar 2026)',
            'Registry Serial: SE-REC-2026-88410',
          ]),
        },
        {
          filename: 'Q1_Generation_Ledger.csv',
          mimeType: 'text/csv',
          content: enc.encode(
            'Month,GeneratedKWh,GridExportKWh,CarbonOffsetTons\n2026-01,34200,8120,24.1\n2026-02,38950,10450,27.5\n2026-03,45250,14110,31.9\n'
          ),
        },
      ],
    },
    {
      fileName: 'FW_Harborline_Marine_Insurance_COI.eml',
      from: 'Jordan Reyes <jreyes@mycompany.internal>',
      to: 'compliance@mycompany.internal',
      date: 'Mon, 16 Mar 2026 10:05:00 -0800',
      subject: 'FW: 2026 Certificate of Insurance & Vessel Inspection',
      body: [
        'Forwarding this over for our vendor folder archive.',
        '',
        '-----Original Message-----',
        'From: Claire Bennett <cbennett@harborlinemarine.com>',
        'Sent: Monday, March 16, 2026 9:18 AM',
        'To: Jordan Reyes <jreyes@mycompany.internal>',
        'Subject: 2026 Certificate of Insurance & Vessel Inspection',
        '',
        'Hi Jordan, attached is our renewed COI for 2026-2027.',
      ].join('\n'),
      attachments: [
        {
          filename: 'Harborline_COI_2026.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Harborline Marine — Certificate of Liability Insurance', [
            'Insured: Harborline Marine Services Inc.',
            'Policy Number: HM-GL-904821',
            'Coverage Limit: $5,000,000 Marine General Liability',
            'Effective: March 15, 2026 — March 15, 2027',
          ]),
        },
      ],
    },
    {
      fileName: 'Contractor_Site_Photos_Receipt.eml',
      from: 'Marcus Webb <mwebb.fieldwork@gmail.com>',
      to: 'ops@northstar-ops.com',
      date: 'Sun, 15 Mar 2026 17:48:00 -0800',
      subject: 'Dock B Electrical Inspection Receipt',
      body: 'Hi, attached is the inspection receipt from Friday morning. Thanks, Marcus',
      attachments: [
        {
          filename: 'Dock_B_Inspection_Receipt.pdf',
          mimeType: 'application/pdf',
          content: buildMinimalPdf('Field Inspection Receipt — Dock B', [
            'Inspector: Marcus Webb (Independent Electrical Contractor)',
            'Date: March 13, 2026',
            'Amount Paid: $475.00',
            'Notes: Panel 4B breakers tested and certified compliant.',
          ]),
        },
      ],
    },
  ];

  return specs.map(buildEmlFile);
}
