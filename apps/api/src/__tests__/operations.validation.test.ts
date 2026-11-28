import { describe, expect, it } from 'vitest';
import { canTransitionOperation, initialOperationStatus, operationInput } from '../routes/operations.js';

const productId = '507f1f77bcf86cd799439011';

describe('product operation validation', () => {
  it('requires a destination for shipments', () => {
    expect(() => operationInput.parse({ operationCode: 'SHP-01', operationType: 'shipment', productId })).toThrow();
    expect(operationInput.parse({ operationCode: 'SHP-01', operationType: 'shipment', productId, destination: 'Distribution centre' }).operationType).toBe('shipment');
  });

  it('requires an issue summary for service and a reason for returns', () => {
    expect(() => operationInput.parse({ operationCode: 'SRV-01', operationType: 'service', productId })).toThrow();
    expect(() => operationInput.parse({ operationCode: 'RET-01', operationType: 'return', productId })).toThrow();
    expect(() => operationInput.parse({ operationCode: 'RET-02', operationType: 'return', productId, returnReason: 'Damaged on arrival', organizationId: 'attacker' })).toThrow();
  });

  it('rejects invalid references and unknown client-controlled fields', () => {
    expect(() => operationInput.parse({ operationCode: 'SHP-02', operationType: 'shipment', productId: 'bad', destination: 'Depot' })).toThrow();
    expect(() => operationInput.parse({ operationCode: 'SHP-03', operationType: 'shipment', productId, destination: 'Depot', status: 'delivered' })).toThrow();
  });
});

describe('operation lifecycle transitions', () => {
  it('starts each workflow in its server-defined initial state', () => {
    expect(initialOperationStatus('shipment')).toBe('pending');
    expect(initialOperationStatus('service')).toBe('opened');
    expect(initialOperationStatus('return')).toBe('requested');
  });

  it('enforces shipment sequencing', () => {
    expect(canTransitionOperation('shipment', 'pending', 'packed')).toBe(true);
    expect(canTransitionOperation('shipment', 'pending', 'delivered')).toBe(false);
    expect(canTransitionOperation('shipment', 'delivered', 'packed')).toBe(false);
  });

  it('enforces service repair sequencing', () => {
    expect(canTransitionOperation('service', 'opened', 'triaged')).toBe(true);
    expect(canTransitionOperation('service', 'opened', 'resolved')).toBe(false);
    expect(canTransitionOperation('service', 'waiting-parts', 'in-repair')).toBe(true);
  });

  it('requires inspection before return disposition', () => {
    expect(canTransitionOperation('return', 'requested', 'authorized')).toBe(true);
    expect(canTransitionOperation('return', 'received', 'refurbished')).toBe(false);
    expect(canTransitionOperation('return', 'inspected', 'refurbished')).toBe(true);
  });
});
