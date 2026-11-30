import { describe, expect, it } from 'vitest';
import { evidenceReferenceInput, nextQualityStatus, qualityCaseInput, summarizeCriteria } from '../routes/quality.js';

describe('quality and compliance case validation', () => {
  it('accepts a tenant-neutral case payload and bounded criteria', () => {
    const parsed = qualityCaseInput.parse({
      caseCode: 'QA-001', caseType: 'quality-inspection', title: 'Incoming component inspection',
      criteria: [{ code: 'DIM-01', label: 'Dimensions within tolerance', outcome: 'pass' }],
    });
    expect(parsed.criteria?.[0]?.outcome).toBe('pass');
  });

  it('rejects untrusted tenant fields and invalid references', () => {
    expect(() => qualityCaseInput.parse({ caseCode: 'QA-002', caseType: 'compliance-assessment', title: 'Supplier review', organizationId: 'attacker' })).toThrow();
    expect(() => qualityCaseInput.parse({ caseCode: 'QA-003', caseType: 'quality-inspection', title: 'Inspection', productId: 'bad-id' })).toThrow();
  });

  it('requires bounded criterion labels and valid outcomes', () => {
    expect(() => qualityCaseInput.parse({ caseCode: 'QA-004', caseType: 'quality-inspection', title: 'Inspection', criteria: [{ code: 'A', label: 'x', outcome: 'unknown' }] })).toThrow();
  });
});

describe('evidence reference boundary', () => {
  const valid = { reference: 'vault/object-123', fileName: 'inspection.pdf', mediaType: 'application/pdf', sizeBytes: 1024, sha256: 'a'.repeat(64) };
  it('accepts opaque references and checksum metadata', () => {
    expect(evidenceReferenceInput.parse(valid).reference).toBe('vault/object-123');
  });
  it('rejects public URLs, unsupported media, oversized and malformed checksums', () => {
    expect(() => evidenceReferenceInput.parse({ ...valid, reference: 'https://example.com/file.pdf' })).toThrow();
    expect(() => evidenceReferenceInput.parse({ ...valid, mediaType: 'application/x-msdownload' })).toThrow();
    expect(() => evidenceReferenceInput.parse({ ...valid, sizeBytes: 30 * 1024 * 1024 })).toThrow();
    expect(() => evidenceReferenceInput.parse({ ...valid, sha256: 'not-a-hash' })).toThrow();
  });
});

describe('quality workflow and deterministic metrics', () => {
  it('allows only declared forward transitions', () => {
    expect(nextQualityStatus('draft', 'submitted')).toBe(true);
    expect(nextQualityStatus('submitted', 'approved')).toBe(false);
    expect(nextQualityStatus('in-review', 'approved')).toBe(true);
    expect(nextQualityStatus('closed', 'in-review')).toBe(false);
  });
  it('computes pass rate from assessed criteria and excludes pending', () => {
    expect(summarizeCriteria([{ outcome: 'pass' }, { outcome: 'fail' }, { outcome: 'not-applicable' }, { outcome: 'pending' }]))
      .toEqual({ total: 4, passed: 1, failed: 1, notApplicable: 1, pending: 1, passRatePercent: 33.33 });
  });
});
