import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

type BankQuestion = {
  id: string;
  contentOrigin?: string;
  sourceReference?: string;
  copyrightStatus?: string;
};

const arshad = read('content/questions/bank-official_traced_arshad.json') as { questions: BankQuestion[] };
const phd = read('content/questions/bank-official_traced_phd.json') as { questions: BankQuestion[] };
const quarantine = read('content/questions/bank-quarantine.json') as { questions: BankQuestion[] };
const registry = read('apps/worker/src/data/canonical-question-registry.json') as {
  records: Array<{ questionId: string; rightsStatus: string; lifecycleStatus: string | null; status: string }>;
};
const arshad1405RightsGate = read(
  'content/exam-import-staging/management-1142-2162-20261115/manual-review/arshad-1405-rights-release-gate.json',
) as {
  rightsEvidence: {
    permissionDocumentProvided: boolean;
    decision: string;
    attestationReference: string;
    documentReviewStatus: string;
  };
  gates: { contentRights: string; production: string; distribution: string };
  disposition: {
    allowedUse: string[];
    publicationStatus: string;
    productionServableQuestions: number;
    rightsStatus: string;
    rightsGateCleared: boolean;
    ownerAttestationReference: string;
  };
};

const isAuthored = (q: BankQuestion) =>
  q.contentOrigin === 'authored' || (q.sourceReference ?? '').includes('تألیف');

describe('owner-attested question bank release', () => {
  it('marks every official question in both banks as owner-attested', () => {
    const official = [...arshad.questions, ...phd.questions].filter((q) => !isAuthored(q));
    expect(official.length).toBeGreaterThan(6000);
    expect(official.every((q) => q.copyrightStatus === 'owner_attested_permission')).toBe(true);
  });

  it('keeps authored content as original_ael, not owner-attested', () => {
    const authored = [...arshad.questions, ...phd.questions].filter(isAuthored);
    expect(authored.length).toBe(262);
    expect(authored.every((q) => q.copyrightStatus === 'original_ael')).toBe(true);
  });

  it('keeps scientific quarantine pending and never owner-attested', () => {
    expect(quarantine.questions).toHaveLength(17);
    expect(quarantine.questions.every((q) => q.copyrightStatus === 'pending_review')).toBe(true);
  });

  it('propagates owner permission into the served canonical registry', () => {
    const officialIds = new Set(
      [...arshad.questions, ...phd.questions].filter((q) => !isAuthored(q)).map((q) => q.id),
    );
    const served = registry.records.filter((r) => officialIds.has(r.questionId));
    expect(served.length).toBeGreaterThan(6000);
    expect(served.every((r) => r.rightsStatus === 'owner_attested_permission')).toBe(true);
  });

  it('keeps every quarantined record blocked even when its rights are cleared', () => {
    const quarantined = registry.records.filter((r) => r.lifecycleStatus === 'quarantined');
    expect(quarantined.length).toBeGreaterThan(0);
    expect(quarantined.every((r) => r.status === 'blocked')).toBe(true);
  });
});

describe('1142/319A owner-attested rights gate', () => {
  it('records the owner attestation without clearing scientific or publication gates', () => {
    expect(arshad1405RightsGate.rightsEvidence.permissionDocumentProvided).toBe(false);
    expect(arshad1405RightsGate.rightsEvidence.decision).toBe('owner_attested_permission');
    expect(arshad1405RightsGate.rightsEvidence.documentReviewStatus).toBe('not_independently_reviewed');
    expect(arshad1405RightsGate.rightsEvidence.attestationReference).toBe(
      'docs/audit/LEGAL_RELEASE_EXECUTION_REPORT_FA.md',
    );
    expect(arshad1405RightsGate.gates.contentRights).toBe('owner_attested_permission');
    expect(arshad1405RightsGate.gates.production).toBe('blocked_pending_non_rights_gates');
    expect(arshad1405RightsGate.gates.distribution).toBe('blocked_pending_non_rights_gates');
    expect(arshad1405RightsGate.disposition.rightsStatus).toBe('owner_attested_permission');
    expect(arshad1405RightsGate.disposition.rightsGateCleared).toBe(true);
    expect(arshad1405RightsGate.disposition.publicationStatus).toBe('staging_only');
    expect(arshad1405RightsGate.disposition.productionServableQuestions).toBe(0);
    expect(arshad1405RightsGate.disposition.allowedUse).toEqual([]);
    expect(arshad1405RightsGate.disposition.ownerAttestationReference).toBe(
      'docs/audit/LEGAL_RELEASE_EXECUTION_REPORT_FA.md',
    );
  });
});

describe('independent sources stay outside owner attestation', () => {
  it('does not grant owner permission to ministry syllabus or national library', () => {
    const csv = readFileSync('content/research/source-registry.csv', 'utf8').trim().split('\n');
    const rows = csv.slice(1).map((line) => line.split(','));
    for (const row of rows) {
      const id = row[0] ?? '';
      if (id.startsWith('src-msrt') || id.startsWith('src-nlai')) {
        expect(row[row.length - 1]).not.toBe('owner_attested_permission');
      }
    }
  });
});
