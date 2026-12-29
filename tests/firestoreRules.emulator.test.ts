import test, { after, before, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'ajarealventures';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

const NOW_TS = Timestamp.fromDate(new Date('2026-12-29T10:00:00.000Z'));

async function seedFixtureData(env: RulesTestEnvironment) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    // Global Admin Marker (Console/IAM provisioned operator — NOT a member of ws_org_b)
    await setDoc(doc(db, 'admins', 'uid_admin'), {
      uid: 'uid_admin',
      email: 'admin@ajarealventures.com',
      grantedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
      grantedAt: NOW_TS,
    });

    // User profile for admin-update test
    await setDoc(doc(db, 'users', 'uid_agent_1'), {
      uid: 'uid_agent_1',
      displayName: 'Agent One',
      email: 'agent1@ajarealventures.com',
      photoURL: '',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Global Trusted Roles (/roles/{uid})
    const roleDocs = [
      {
        uid: 'uid_admin',
        email: 'admin@ajarealventures.com',
        role: 'CHAIRMAN',
        cadreRank: 'CC',
        workspaceId: 'ws_org_a',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_chair_a',
        email: 'chair.a@ajarealventures.com',
        role: 'CHAIRMAN',
        cadreRank: 'CC',
        workspaceId: 'ws_org_a',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_sm_south',
        email: 'sm.south@ajarealventures.com',
        role: 'SENIOR_MANAGEMENT',
        cadreRank: 'SRED',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_sm_south_2',
        email: 'sm.south2@ajarealventures.com',
        role: 'SENIOR_MANAGEMENT',
        cadreRank: 'ED',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_sm_reassigned',
        email: 'sm.reassigned@ajarealventures.com',
        role: 'SENIOR_MANAGEMENT',
        cadreRank: 'ED',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_north',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_mgr_alpha',
        email: 'mgr.alpha@ajarealventures.com',
        role: 'MANAGER',
        cadreRank: 'GM',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_mgr_alpha_2',
        email: 'mgr.alpha2@ajarealventures.com',
        role: 'MANAGER',
        cadreRank: 'DGM',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_mgr_reassigned',
        email: 'mgr.reassigned@ajarealventures.com',
        role: 'MANAGER',
        cadreRank: 'GM',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        teamId: 'team_beta',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_agent_1',
        email: 'agent1@ajarealventures.com',
        role: 'AGENT',
        cadreRank: 'MM',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        seniorManagementUid: 'uid_sm_south',
        memberId: 'AJA000011',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_agent_2',
        email: 'agent2@ajarealventures.com',
        role: 'AGENT',
        cadreRank: 'MM',
        workspaceId: 'ws_org_a',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        seniorManagementUid: 'uid_sm_south',
        memberId: 'AJA000012',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_cust_a',
        email: 'custa@example.com',
        role: 'CUSTOMER',
        workspaceId: 'ws_org_a',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_cust_b',
        email: 'custb@example.com',
        role: 'CUSTOMER',
        workspaceId: 'ws_org_a',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_suspended_role',
        email: 'suspended.role@ajarealventures.com',
        role: 'AGENT',
        cadreRank: 'MM',
        workspaceId: 'ws_org_a',
        teamId: 'team_alpha',
        status: 'SUSPENDED',
      },
      {
        uid: 'uid_susp_member',
        email: 'susp.member@ajarealventures.com',
        role: 'AGENT',
        cadreRank: 'MM',
        workspaceId: 'ws_org_a',
        teamId: 'team_alpha',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_revoked_member',
        email: 'revoked.member@ajarealventures.com',
        role: 'AGENT',
        cadreRank: 'MM',
        workspaceId: 'ws_org_a',
        teamId: 'team_alpha',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_conflict',
        email: 'conflict@ajarealventures.com',
        role: 'AGENT',
        cadreRank: 'MM',
        workspaceId: 'ws_org_a',
        teamId: 'team_alpha',
        status: 'ACTIVE',
      },
    ];

    for (const r of roleDocs) {
      await setDoc(doc(db, 'roles', r.uid), {
        ...r,
        assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
        createdAt: NOW_TS,
        updatedAt: NOW_TS,
      });
    }

    // Two isolated Organization Workspaces (ws_org_a and ws_org_b)
    for (const wsId of ['ws_org_a', 'ws_org_b']) {
      await setDoc(doc(db, 'workspaces', wsId), {
        ownerId: 'uid_admin',
        name: `AJA Workspace ${wsId}`,
        activeRoleLabel: 'CHAIRMAN',
        ccCommissionPercent: 0,
        emailEnabled: false,
        smsEnabled: false,
        whatsappConsent: false,
        createdAt: NOW_TS,
        updatedAt: NOW_TS,
      });
    }

    // Trusted Workspace Members in ws_org_a (NOTE: uid_admin is member of ws_org_a ONLY, NOT ws_org_b)
    const membersA = [
      { uid: 'uid_admin', role: 'CHAIRMAN', status: 'ACTIVE' },
      { uid: 'uid_chair_a', role: 'CHAIRMAN', status: 'ACTIVE' },
      { uid: 'uid_sm_south', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_south', status: 'ACTIVE' },
      { uid: 'uid_sm_south_2', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_south', status: 'ACTIVE' },
      { uid: 'uid_sm_reassigned', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_north', status: 'ACTIVE' },
      {
        uid: 'uid_mgr_alpha',
        role: 'MANAGER',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_mgr_alpha_2',
        role: 'MANAGER',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_mgr_reassigned',
        role: 'MANAGER',
        orgUnitId: 'org_south',
        teamId: 'team_beta',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_agent_1',
        role: 'AGENT',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        seniorManagementUid: 'uid_sm_south',
        memberId: 'AJA000011',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_agent_2',
        role: 'AGENT',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        seniorManagementUid: 'uid_sm_south',
        memberId: 'AJA000012',
        status: 'ACTIVE',
      },
      { uid: 'uid_cust_a', role: 'CUSTOMER', status: 'ACTIVE' },
      { uid: 'uid_cust_b', role: 'CUSTOMER', status: 'ACTIVE' },
      {
        uid: 'uid_suspended_role',
        role: 'AGENT',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        status: 'ACTIVE',
      },
      {
        uid: 'uid_susp_member',
        role: 'AGENT',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        status: 'SUSPENDED',
      },
      {
        uid: 'uid_revoked_member',
        role: 'AGENT',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        managerUid: 'uid_mgr_alpha',
        status: 'REVOKED',
      },
      {
        // Conflicting role: /roles has AGENT, /members has MANAGER
        uid: 'uid_conflict',
        role: 'MANAGER',
        orgUnitId: 'org_south',
        teamId: 'team_alpha',
        seniorManagementUid: 'uid_sm_south',
        status: 'ACTIVE',
      },
    ];

    for (const m of membersA) {
      await setDoc(doc(db, 'workspaces', 'ws_org_a', 'members', m.uid), {
        ...m,
        workspaceId: 'ws_org_a',
        assignedBy: 'uid_admin',
        createdAt: NOW_TS,
        updatedAt: NOW_TS,
      });
    }

    // Ventures in ws_org_a and ws_org_b
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'ventures', 'v_amaravati'), {
      ownerId: 'uid_chair_a',
      ventureCode: 'AJA-AMR-01',
      name: 'AJA Amaravati Crown',
      location: 'Amaravati',
      district: 'Guntur',
      reraNumber: 'P07240011223',
      totalAcres: 45,
      pricePerSqYd: 24000,
      defaultRateColumn: 2000,
      status: 'ACTIVE',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_b', 'ventures', 'v_other_org'), {
      ownerId: 'uid_other_chair',
      ventureCode: 'OTH-01',
      name: 'Other Org Venture',
      location: 'Vizag',
      district: 'Visakhapatnam',
      reraNumber: 'P03240099887',
      totalAcres: 20,
      pricePerSqYd: 18000,
      defaultRateColumn: 1800,
      status: 'ACTIVE',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Leads in ws_org_a
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1'), {
      ownerId: 'uid_agent_1',
      leadId: 'LEAD-A1',
      customerName: 'Ramesh Kumar',
      mobile: '9848011111',
      ventureId: 'v_amaravati',
      budget: 4500000,
      source: 'WEBSITE',
      status: 'NEW',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Reassigned lead: created by uid_agent_1 (ownerId), reassigned to uid_agent_2 (HIGH-01 test)
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_reassigned'), {
      ownerId: 'uid_agent_1',
      leadId: 'LEAD-REASSIGN',
      customerName: 'Reassigned Lead',
      mobile: '9848011999',
      ventureId: 'v_amaravati',
      budget: 4800000,
      source: 'REFERRAL',
      status: 'CONTACTED',
      assignedAgentUid: 'uid_agent_2',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Historical lead from team_alpha whose managerUid was reassigned to team_beta (HIGH-02 test)
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_stale_mgr'), {
      ownerId: 'uid_agent_1',
      leadId: 'LEAD-STALE-MGR',
      customerName: 'Old Team Lead',
      mobile: '9848011888',
      ventureId: 'v_amaravati',
      budget: 5100000,
      source: 'WEBSITE',
      status: 'NEW',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_reassigned',
      seniorManagementUid: 'uid_sm_reassigned',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_beta_south'), {
      ownerId: 'uid_admin',
      leadId: 'LEAD-B1',
      customerName: 'Lakshmi Devi',
      mobile: '9848033333',
      ventureId: 'v_amaravati',
      budget: 6000000,
      source: 'WEBSITE',
      status: 'SITE_VISIT',
      assignedAgentUid: 'uid_agent_beta',
      managerUid: 'uid_mgr_beta',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_beta',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_north'), {
      ownerId: 'uid_admin',
      leadId: 'LEAD-N1',
      customerName: 'North Region Prospect',
      mobile: '9848044444',
      ventureId: 'v_amaravati',
      budget: 7000000,
      source: 'WEBSITE',
      status: 'NEW',
      assignedAgentUid: 'uid_agent_north',
      managerUid: 'uid_mgr_north',
      seniorManagementUid: 'uid_sm_north',
      teamId: 'team_north',
      orgUnitId: 'org_north',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Missing scope fields lead (fail-closed test)
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_missing_scope'), {
      ownerId: 'uid_admin',
      leadId: 'LEAD-NOSCOPE',
      customerName: 'No Scope Lead',
      mobile: '9848044555',
      ventureId: 'v_amaravati',
      budget: 3000000,
      source: 'WEBSITE',
      status: 'NEW',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Customers in ws_org_a
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'customers', 'cust_a'), {
      ownerId: 'uid_agent_1',
      customerId: 'CUST-A',
      fullName: 'Customer A',
      mobile: '9848055551',
      customerUid: 'uid_cust_a',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'customers', 'cust_b'), {
      ownerId: 'uid_agent_2',
      customerId: 'CUST-B',
      fullName: 'Customer B',
      mobile: '9848055552',
      customerUid: 'uid_cust_b',
      assignedAgentUid: 'uid_agent_2',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Bookings & Payments in ws_org_a (doc ID matches bookingId for MED-01 booking linkage)
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'bookings', 'bk_a'), {
      ownerId: 'uid_agent_1',
      bookingId: 'bk_a',
      ventureId: 'v_amaravati',
      plotNumber: 'A-101',
      customerName: 'Customer A',
      agentMemberId: 'AJA000011',
      areaSqYd: 200,
      rateColumn: 2000,
      agreementAmount: 4000000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
      customerUid: 'uid_cust_a',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'bookings', 'bk_b'), {
      ownerId: 'uid_agent_2',
      bookingId: 'bk_b',
      ventureId: 'v_amaravati',
      plotNumber: 'A-102',
      customerName: 'Customer B',
      agentMemberId: 'AJA000012',
      areaSqYd: 200,
      rateColumn: 2000,
      agreementAmount: 4000000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
      customerUid: 'uid_cust_b',
      assignedAgentUid: 'uid_agent_2',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'payments', 'pay_a'), {
      ownerId: 'uid_agent_1',
      paymentId: 'PAY-A1',
      bookingId: 'bk_a',
      customerName: 'Customer A',
      amount: 500000,
      method: 'BANK_TRANSFER',
      reference: 'UTR-0001',
      status: 'PENDING',
      customerUid: 'uid_cust_a',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    // Financial Ledger Collections (backend-created only)
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'commissions', 'comm_a1'), {
      ownerId: 'uid_admin',
      commissionId: 'COMM-A1',
      bookingId: 'bk_a',
      paymentId: 'PAY-A1',
      recipientUid: 'uid_agent_1',
      recipientMemberId: 'AJA000011',
      recipientName: 'Agent 1',
      rank: 'MM',
      differentialPercent: 55,
      commissionAmount: 110000,
      status: 'PENDING',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'commissions', 'comm_a2'), {
      ownerId: 'uid_admin',
      commissionId: 'COMM-A2',
      bookingId: 'bk_b',
      paymentId: 'PAY-B1',
      recipientUid: 'uid_agent_2',
      recipientMemberId: 'AJA000012',
      recipientName: 'Agent 2',
      rank: 'MM',
      differentialPercent: 55,
      commissionAmount: 110000,
      status: 'PENDING',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'commissionLedger', 'cled_1'), {
      ownerId: 'uid_admin',
      recipientUid: 'uid_agent_1',
      amountPaise: 11000000,
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'walletTransactions', 'wtx_1'), {
      ownerId: 'uid_admin',
      recipientUid: 'uid_agent_1',
      creditPaise: 11000000,
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'payouts', 'po_a1'), {
      ownerId: 'uid_admin',
      payoutId: 'PO-A1',
      recipientUid: 'uid_agent_1',
      amount: 110000,
      status: 'REQUESTED',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: NOW_TS,
      updatedAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'settlements', 'set_1'), {
      ownerId: 'uid_admin',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      status: 'PENDING',
      createdAt: NOW_TS,
    });

    // Audit Logs
    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'auditLogs', 'aud_alpha'), {
      ownerId: 'uid_agent_1',
      actorUid: 'uid_agent_1',
      source: 'CLIENT_APP',
      action: 'LEAD_NOTE_ADDED',
      entityRef: 'LEAD-A1',
      details: 'Logged customer call note',
      actorName: 'Agent 1',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      createdAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'financialAuditLogs', 'faud_south'), {
      ownerId: 'uid_admin',
      action: 'COMMISSION_APPROVED',
      entityRef: 'COMM-A1',
      orgUnitId: 'org_south',
      seniorManagementUid: 'uid_sm_south',
      createdAt: NOW_TS,
    });

    await setDoc(doc(db, 'workspaces', 'ws_org_a', 'securityAuditLogs', 'saud_1'), {
      ownerId: 'uid_admin',
      action: 'ROLE_ASSIGNED',
      entityRef: 'uid_mgr_alpha',
      createdAt: NOW_TS,
    });
  });
}

function authedDb(uid: string, emailVerified = true) {
  return testEnv
    .authenticatedContext(uid, {
      email: `${uid}@ajarealventures.com`,
      email_verified: emailVerified,
    })
    .firestore();
}

before(async () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seedFixtureData(testEnv);
});

after(async () => {
  await testEnv.cleanup();
});

// -----------------------------------------------------------------------------
// CORE ACCESS & BOOTSTRAP PROTECTION TESTS (1–5)
// -----------------------------------------------------------------------------

test('1. Anonymous access is strictly denied across all collections', async () => {
  const anonDb = testEnv.unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(anonDb, 'test', 'connection')));
  await assertFails(getDoc(doc(anonDb, 'roles', 'uid_chair_a')));
  await assertFails(getDoc(doc(anonDb, 'admins', 'uid_admin')));
  await assertFails(getDoc(doc(anonDb, 'workspaces', 'ws_org_a')));
  await assertFails(getDoc(doc(anonDb, 'workspaces', 'ws_org_a', 'ventures', 'v_amaravati')));
  await assertFails(getDoc(doc(anonDb, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1')));
  await assertFails(getDoc(doc(anonDb, 'workspaces', 'ws_org_a', 'commissions', 'comm_a1')));
  await assertFails(
    setDoc(doc(anonDb, 'workspaces', 'ws_org_a', 'leads', 'anon_lead'), { customerName: 'Anon' })
  );
});

test('2. Unverified users cannot write profiles/workspaces or read org data', async () => {
  const unverifiedDb = authedDb('uid_agent_1', false);

  await assertSucceeds(getDoc(doc(unverifiedDb, 'test', 'connection')));
  await assertSucceeds(getDoc(doc(unverifiedDb, 'roles', 'uid_agent_1')));

  await assertFails(getDoc(doc(unverifiedDb, 'workspaces', 'ws_org_a')));
  await assertFails(getDoc(doc(unverifiedDb, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1')));
  await assertFails(
    setDoc(doc(unverifiedDb, 'users', 'uid_agent_1'), {
      uid: 'uid_agent_1',
      displayName: 'Unverified Agent',
      email: 'agent1@ajarealventures.com',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

test('3. HIGH-04: /admins/{uid} is locked against ALL browser writes and global admin cannot access non-member workspaces', async () => {
  const adminDb = authedDb('uid_admin', true);
  const agentDb = authedDb('uid_agent_1', true);

  // Neither ordinary user nor existing verified admin can create/update/delete /admins/{uid}
  await assertFails(
    setDoc(doc(agentDb, 'admins', 'uid_agent_1'), {
      uid: 'uid_agent_1',
      email: 'agent1@ajarealventures.com',
      grantedBy: 'uid_agent_1',
      grantedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(adminDb, 'admins', 'uid_new_admin'), {
      uid: 'uid_new_admin',
      email: 'newadmin@ajarealventures.com',
      grantedBy: 'uid_admin',
      grantedAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(doc(adminDb, 'admins', 'uid_admin')));

  // Global admin is NOT a member of ws_org_b -> DENIED reading ws_org_b workspace data
  await assertFails(getDoc(doc(adminDb, 'workspaces', 'ws_org_b')));
  await assertFails(getDoc(doc(adminDb, 'workspaces', 'ws_org_b', 'ventures', 'v_other_org')));

  // Global admin IS an active Chairman member of ws_org_a -> ALLOWED reading ws_org_a
  await assertSucceeds(getDoc(doc(adminDb, 'workspaces', 'ws_org_a')));
  await assertSucceeds(getDoc(doc(adminDb, 'workspaces', 'ws_org_a', 'ventures', 'v_amaravati')));
});

test('4. Self-promotion denied; verified admin can provision another user role & workspace membership', async () => {
  const agentDb = authedDb('uid_agent_1', true);
  const adminDb = authedDb('uid_admin', true);

  // Self-promotion denied for ordinary users and admins alike
  await assertFails(
    setDoc(doc(agentDb, 'roles', 'uid_agent_1'), {
      uid: 'uid_agent_1',
      email: 'agent1@ajarealventures.com',
      role: 'CHAIRMAN',
      cadreRank: 'CC',
      status: 'ACTIVE',
      assignedBy: 'uid_agent_1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(adminDb, 'roles', 'uid_admin'), {
      role: 'CHAIRMAN',
      updatedAt: serverTimestamp(),
    })
  );

  // Admin can provision another user's role & membership (non-CC for Manager)
  await assertSucceeds(
    setDoc(doc(adminDb, 'roles', 'uid_new_mgr'), {
      uid: 'uid_new_mgr',
      email: 'new.mgr@ajarealventures.com',
      role: 'MANAGER',
      cadreRank: 'GM',
      workspaceId: 'ws_org_a',
      orgUnitId: 'org_south',
      teamId: 'team_gamma',
      status: 'ACTIVE',
      assignedBy: 'uid_admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(adminDb, 'workspaces', 'ws_org_a', 'members', 'uid_new_mgr'), {
      uid: 'uid_new_mgr',
      workspaceId: 'ws_org_a',
      role: 'MANAGER',
      status: 'ACTIVE',
      orgUnitId: 'org_south',
      teamId: 'team_gamma',
      seniorManagementUid: 'uid_sm_south',
      assignedBy: 'uid_admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // CC cadreRank for non-CHAIRMAN denied; hard delete denied
  await assertFails(
    setDoc(doc(adminDb, 'roles', 'uid_illegal_cc'), {
      uid: 'uid_illegal_cc',
      email: 'illegal@ajarealventures.com',
      role: 'MANAGER',
      cadreRank: 'CC',
      status: 'ACTIVE',
      assignedBy: 'uid_admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(doc(adminDb, 'roles', 'uid_agent_1')));
  await assertFails(deleteDoc(doc(adminDb, 'workspaces', 'ws_org_a', 'members', 'uid_agent_1')));
});

test('5. LOW-01(8): Verified admin can update another user profile while peers are denied', async () => {
  const adminDb = authedDb('uid_admin', true);
  const agent2Db = authedDb('uid_agent_2', true);

  await assertSucceeds(
    updateDoc(doc(adminDb, 'users', 'uid_agent_1'), {
      displayName: 'Agent One (Verified)',
      updatedAt: serverTimestamp(),
    })
  );

  await assertFails(
    updateDoc(doc(agent2Db, 'users', 'uid_agent_1'), {
      displayName: 'Hijacked',
      updatedAt: serverTimestamp(),
    })
  );
});

// -----------------------------------------------------------------------------
// MEMBERSHIP STATUS & CONFLICT TESTS (LOW-01 Items 1, 2, 3)
// -----------------------------------------------------------------------------

test('6. LOW-01(1,2,3): Suspended membership, revoked membership, suspended global role, and conflicting role/membership are all denied', async () => {
  for (const uid of [
    'uid_suspended_role',
    'uid_susp_member',
    'uid_revoked_member',
    'uid_conflict',
  ]) {
    const db = authedDb(uid, true);
    await assertFails(getDoc(doc(db, 'workspaces', 'ws_org_a')));
    await assertFails(getDoc(doc(db, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1')));
    await assertFails(getDoc(doc(db, 'workspaces', 'ws_org_a', 'ventures', 'v_amaravati')));
  }
});

// -----------------------------------------------------------------------------
// HIGH-01 & HIGH-02: STRICT HIERARCHY, REASSIGNMENT, OVERLAPPING TEAMS & CREATION
// -----------------------------------------------------------------------------

test('7. HIGH-01 & LOW-01(5): Agent loses read & update access immediately upon lead reassignment; Agent 2 gains access', async () => {
  const agent1Db = authedDb('uid_agent_1', true);
  const agent2Db = authedDb('uid_agent_2', true);

  // Agent 1 originally created lead_reassigned (ownerId == uid_agent_1), now assigned to uid_agent_2 -> DENIED
  await assertFails(getDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_reassigned')));
  await assertFails(
    updateDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_reassigned'), {
      status: 'LOST',
      notes: 'Stale agent tampering',
      updatedAt: serverTimestamp(),
    })
  );

  // Agent 2 is the new assignedAgentUid -> ALLOWED read & status/notes update
  await assertSucceeds(getDoc(doc(agent2Db, 'workspaces', 'ws_org_a', 'leads', 'lead_reassigned')));
  await assertSucceeds(
    updateDoc(doc(agent2Db, 'workspaces', 'ws_org_a', 'leads', 'lead_reassigned'), {
      status: 'SITE_VISIT',
      notes: 'Scheduled by Agent 2',
      updatedAt: serverTimestamp(),
    })
  );
});

test('8. HIGH-02 & LOW-01(4): Overlapping Manager teamId and reassigned Manager/SM stale access are strictly blocked', async () => {
  const mgr1Db = authedDb('uid_mgr_alpha', true);
  const mgr2Db = authedDb('uid_mgr_alpha_2', true);
  const mgrReassignedDb = authedDb('uid_mgr_reassigned', true);
  const sm1Db = authedDb('uid_sm_south', true);
  const sm2Db = authedDb('uid_sm_south_2', true);
  const smReassignedDb = authedDb('uid_sm_reassigned', true);

  // Positive: Manager Alpha queries own team_alpha + managerUid records
  await assertSucceeds(
    getDocs(
      query(
        collection(mgr1Db, 'workspaces', 'ws_org_a', 'leads'),
        where('teamId', '==', 'team_alpha'),
        where('managerUid', '==', 'uid_mgr_alpha'),
        limit(20)
      )
    )
  );
  await assertSucceeds(getDoc(doc(mgr1Db, 'workspaces', 'ws_org_a', 'commissions', 'comm_a1')));
  await assertSucceeds(
    getDocs(
      query(
        collection(mgr1Db, 'workspaces', 'ws_org_a', 'members'),
        where('teamId', '==', 'team_alpha'),
        where('managerUid', '==', 'uid_mgr_alpha'),
        limit(20)
      )
    )
  );

  // Negative: Manager Alpha-2 shares team_alpha but has different managerUid -> DENIED Manager Alpha's records
  await assertFails(getDoc(doc(mgr2Db, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1')));
  await assertFails(getDoc(doc(mgr2Db, 'workspaces', 'ws_org_a', 'customers', 'cust_a')));
  await assertFails(getDoc(doc(mgr2Db, 'workspaces', 'ws_org_a', 'commissions', 'comm_a1')));
  await assertFails(getDoc(doc(mgr2Db, 'workspaces', 'ws_org_a', 'auditLogs', 'aud_alpha')));

  // Negative: Reassigned Manager (now on team_beta) cannot read historical team_alpha lead_stale_mgr
  await assertFails(getDoc(doc(mgrReassignedDb, 'workspaces', 'ws_org_a', 'leads', 'lead_stale_mgr')));

  // Positive: Senior Management South queries org_south + seniorManagementUid
  await assertSucceeds(
    getDocs(
      query(
        collection(sm1Db, 'workspaces', 'ws_org_a', 'leads'),
        where('orgUnitId', '==', 'org_south'),
        where('seniorManagementUid', '==', 'uid_sm_south'),
        limit(20)
      )
    )
  );
  await assertSucceeds(
    getDoc(doc(sm1Db, 'workspaces', 'ws_org_a', 'financialAuditLogs', 'faud_south'))
  );

  // Negative: Overlapping SM South 2 & Reassigned SM (now org_north) DENIED SM South's records
  await assertFails(getDoc(doc(sm2Db, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1')));
  await assertFails(getDoc(doc(smReassignedDb, 'workspaces', 'ws_org_a', 'leads', 'lead_stale_mgr')));
  await assertFails(getDoc(doc(sm1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_north')));
  await assertFails(getDoc(doc(sm1Db, 'workspaces', 'ws_org_a', 'securityAuditLogs', 'saud_1')));
});

test('9. HIGH-02: Agents and Managers cannot inject spoofed teamId, managerUid, or orgUnitId on create', async () => {
  const agent1Db = authedDb('uid_agent_1', true);
  const mgr1Db = authedDb('uid_mgr_alpha', true);

  // Positive: Agent 1 creates lead matching their trusted membership hierarchy
  await assertSucceeds(
    setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_valid_a1'), {
      ownerId: 'uid_agent_1',
      leadId: 'LEAD-OK-1',
      customerName: 'Valid Prospect',
      mobile: '9848077777',
      ventureId: 'v_amaravati',
      budget: 4200000,
      source: 'WEBSITE',
      status: 'NEW',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Negative: Agent 1 injects wrong teamId (team_beta) or wrong managerUid or wrong orgUnitId
  await assertFails(
    setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_spoof_team'), {
      ownerId: 'uid_agent_1',
      leadId: 'LEAD-SPOOF-1',
      customerName: 'Spoof Team',
      mobile: '9848077778',
      ventureId: 'v_amaravati',
      budget: 4200000,
      source: 'WEBSITE',
      status: 'NEW',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_beta',
      orgUnitId: 'org_south',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_spoof_org'), {
      ownerId: 'uid_agent_1',
      leadId: 'LEAD-SPOOF-2',
      customerName: 'Spoof Org',
      mobile: '9848077779',
      ventureId: 'v_amaravati',
      budget: 4200000,
      source: 'WEBSITE',
      status: 'NEW',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_north',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Negative: Manager Alpha cannot create a lead under team_beta or org_north
  await assertFails(
    setDoc(doc(mgr1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_mgr_spoof'), {
      ownerId: 'uid_mgr_alpha',
      leadId: 'LEAD-MGR-SPOOF',
      customerName: 'Wrong Team',
      mobile: '9848077780',
      ventureId: 'v_amaravati',
      budget: 4200000,
      source: 'WEBSITE',
      status: 'NEW',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_beta',
      orgUnitId: 'org_south',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

// -----------------------------------------------------------------------------
// CUSTOMER ISOLATION, MED-01 BOOKING LINKAGE & LOW-01(9) OWNERSHIP TAMPERING
// -----------------------------------------------------------------------------

test('10. MED-01 & Customer Isolation: Payment claims require existing linked booking; unrelated bookings & peer records denied', async () => {
  const custADb = authedDb('uid_cust_a', true);
  const agent1Db = authedDb('uid_agent_1', true);

  // Positive: Customer A reads own records & submits PENDING payment for OWN existing booking bk_a
  await assertSucceeds(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'customers', 'cust_a')));
  await assertSucceeds(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'bookings', 'bk_a')));
  await assertSucceeds(
    setDoc(doc(custADb, 'workspaces', 'ws_org_a', 'payments', 'pay_cust_ok'), {
      ownerId: 'uid_cust_a',
      paymentId: 'PAY-CUST-OK',
      bookingId: 'bk_a',
      customerName: 'Customer A',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-OK-01',
      status: 'PENDING',
      customerUid: 'uid_cust_a',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Negative (MED-01): Customer A CANNOT submit payment against Customer B's booking bk_b or missing booking
  await assertFails(
    setDoc(doc(custADb, 'workspaces', 'ws_org_a', 'payments', 'pay_cust_wrong_bk'), {
      ownerId: 'uid_cust_a',
      paymentId: 'PAY-WRONG-BK',
      bookingId: 'bk_b',
      customerName: 'Customer A',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-BAD-01',
      status: 'PENDING',
      customerUid: 'uid_cust_a',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(custADb, 'workspaces', 'ws_org_a', 'payments', 'pay_cust_ghost_bk'), {
      ownerId: 'uid_cust_a',
      paymentId: 'PAY-GHOST-BK',
      bookingId: 'bk_does_not_exist',
      customerName: 'Customer A',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-BAD-02',
      status: 'PENDING',
      customerUid: 'uid_cust_a',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Negative (MED-01): Agent 1 CANNOT submit payment against Agent 2's booking bk_b
  await assertFails(
    setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'payments', 'pay_agent_wrong_bk'), {
      ownerId: 'uid_agent_1',
      paymentId: 'PAY-AG-BAD',
      bookingId: 'bk_b',
      customerName: 'Customer B',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-BAD-03',
      status: 'PENDING',
      customerUid: 'uid_cust_b',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Positive (MED-01): Agent 1 CAN submit PENDING payment against OWN booking bk_a
  await assertSucceeds(
    setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'payments', 'pay_agent_ok'), {
      ownerId: 'uid_agent_1',
      paymentId: 'PAY-AG-OK',
      bookingId: 'bk_a',
      customerName: 'Customer A',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-OK-02',
      status: 'PENDING',
      customerUid: 'uid_cust_a',
      assignedAgentUid: 'uid_agent_1',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Customer A denied peer records & internal staff/financial collections
  await assertFails(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'customers', 'cust_b')));
  await assertFails(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1')));
  await assertFails(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'commissions', 'comm_a1')));
  await assertFails(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'walletTransactions', 'wtx_1')));
  await assertFails(getDoc(doc(custADb, 'workspaces', 'ws_org_a', 'auditLogs', 'aud_alpha')));
});

test('11. LOW-01(9): Customer ownership and agent assignment tampering on update is strictly denied', async () => {
  const mgr1Db = authedDb('uid_mgr_alpha', true);
  const agent1Db = authedDb('uid_agent_1', true);

  // Manager cannot tamper with customerUid, assignedAgentUid, teamId, or ownerId on customer update
  await assertFails(
    updateDoc(doc(mgr1Db, 'workspaces', 'ws_org_a', 'customers', 'cust_a'), {
      customerUid: 'uid_cust_b',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(mgr1Db, 'workspaces', 'ws_org_a', 'customers', 'cust_a'), {
      assignedAgentUid: 'uid_agent_2',
      updatedAt: serverTimestamp(),
    })
  );

  // Agent cannot change assignedAgentUid or teamId on lead update
  await assertFails(
    updateDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1'), {
      assignedAgentUid: 'uid_agent_2',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_alpha_a1'), {
      teamId: 'team_beta',
      updatedAt: serverTimestamp(),
    })
  );

  // Positive: Manager CAN update allowed contact fields on team customer
  await assertSucceeds(
    updateDoc(doc(mgr1Db, 'workspaces', 'ws_org_a', 'customers', 'cust_a'), {
      fullName: 'Customer A Updated',
      updatedAt: serverTimestamp(),
    })
  );
});

// -----------------------------------------------------------------------------
// MED-02 & LOW-01(10): SCHEMA & MISSING SCOPE FIELD VALIDATION
// -----------------------------------------------------------------------------

test('12. MED-02 & LOW-01(10): Invalid optional hierarchy field types and missing required/scope fields fail securely', async () => {
  const chairADb = authedDb('uid_chair_a', true);
  const mgr1Db = authedDb('uid_mgr_alpha', true);
  const agent1Db = authedDb('uid_agent_1', true);

  // Invalid type in optional hierarchy field (number/array instead of string) -> DENIED even for Chairman
  await assertFails(
    setDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'leads', 'lead_bad_type_1'), {
      ownerId: 'uid_chair_a',
      leadId: 'LEAD-BAD-T1',
      customerName: 'Bad Type',
      mobile: '9848099991',
      ventureId: 'v_amaravati',
      budget: 1000000,
      source: 'WEBSITE',
      status: 'NEW',
      teamId: 12345,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'customers', 'cust_bad_type'), {
      ownerId: 'uid_chair_a',
      customerId: 'CUST-BAD',
      fullName: 'Bad Type Cust',
      mobile: '9848099992',
      orgUnitId: ['org_south'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Missing required field (missing mobile) -> DENIED
  await assertFails(
    setDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'leads', 'lead_missing_req'), {
      ownerId: 'uid_chair_a',
      leadId: 'LEAD-NOREQ',
      customerName: 'No Mobile',
      ventureId: 'v_amaravati',
      budget: 1000000,
      source: 'WEBSITE',
      status: 'NEW',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Record missing scope fields fails closed for Manager & Agent (readable only by Chairman)
  await assertFails(getDoc(doc(mgr1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_missing_scope')));
  await assertFails(getDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'leads', 'lead_missing_scope')));
  await assertSucceeds(getDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'leads', 'lead_missing_scope')));
});

// -----------------------------------------------------------------------------
// FINANCIAL LEDGER PROTECTION TESTS (LOW-01 Item 7)
// -----------------------------------------------------------------------------

test('13. LOW-01(7): Direct browser writes to commissions, commissionLedger, walletTransactions, payouts, settlements, bookings & payments updates are DENIED for ALL roles', async () => {
  for (const uid of ['uid_agent_1', 'uid_mgr_alpha', 'uid_sm_south', 'uid_chair_a', 'uid_admin']) {
    const db = authedDb(uid, true);

    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'payments', 'pay_a'), {
        status: 'VERIFIED',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'bookings', 'bk_a'), {
        status: 'CONFIRMED',
        collectedAmount: 500000,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'commissions', 'comm_a1'), {
        status: 'APPROVED',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, 'workspaces', 'ws_org_a', 'commissionLedger', `cled_bad_${uid}`), {
        ownerId: uid,
        amountPaise: 99999,
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'commissionLedger', 'cled_1'), {
        amountPaise: 99999999,
      })
    );
    await assertFails(
      setDoc(doc(db, 'workspaces', 'ws_org_a', 'walletTransactions', `wtx_bad_${uid}`), {
        ownerId: uid,
        creditPaise: 99999,
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'walletTransactions', 'wtx_1'), {
        creditPaise: 99999999,
      })
    );
    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'payouts', 'po_a1'), {
        status: 'PAID',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, 'workspaces', 'ws_org_a', 'settlements', `set_bad_${uid}`), {
        ownerId: uid,
        status: 'APPROVED',
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'workspaces', 'ws_org_a', 'settlements', 'set_1'), {
        status: 'APPROVED',
      })
    );
  }
});

// -----------------------------------------------------------------------------
// HIGH-03 & LOW-01(6): AUDIT LOG STRICT ALLOWLIST & IMMUTABILITY
// -----------------------------------------------------------------------------

test('14. HIGH-03 & LOW-01(6): Audit log allowlist rejects lowercase, reordered, whitespace-padded & unrecognized actions while allowing approved client actions', async () => {
  const agent1Db = authedDb('uid_agent_1', true);
  const chairADb = authedDb('uid_chair_a', true);

  // Positive: Allowlisted non-privileged client operational action
  await assertSucceeds(
    setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'auditLogs', 'aud_allow_ok'), {
      ownerId: 'uid_agent_1',
      actorUid: 'uid_agent_1',
      source: 'CLIENT_APP',
      action: 'SITE_VISIT_SCHEDULED',
      entityRef: 'LEAD-A1',
      details: 'Scheduled site visit for Saturday',
      actorName: 'Agent 1',
      teamId: 'team_alpha',
      orgUnitId: 'org_south',
      managerUid: 'uid_mgr_alpha',
      seniorManagementUid: 'uid_sm_south',
      createdAt: serverTimestamp(),
    })
  );

  // Negative: Lowercase, reordered, whitespace-padded, unrecognized, and privileged actions ALL DENIED
  for (const forbiddenAction of [
    'COMMISSION_APPROVED',
    'PAYMENT_VERIFIED',
    'payment_verified',
    'commission_approved',
    'VERIFIED_PAYMENT',
    'APPROVED_COMMISSION',
    'GRANTED_ADMIN',
    ' WORKSPACE_SYNCED',
    'WORKSPACE_SYNCED ',
    'site_visit_scheduled',
    'KYC_APPROVED',
    'CUSTOM_EVENT',
  ]) {
    await assertFails(
      setDoc(doc(agent1Db, 'workspaces', 'ws_org_a', 'auditLogs', `aud_reject_${Math.random().toString(36).slice(2, 8)}`), {
        ownerId: 'uid_agent_1',
        actorUid: 'uid_agent_1',
        source: 'CLIENT_APP',
        action: forbiddenAction,
        entityRef: 'REF-1',
        details: 'Bypass attempt',
        actorName: 'Agent 1',
        createdAt: serverTimestamp(),
      })
    );
  }

  // Update & delete denied even for Chairman; financialAuditLogs & securityAuditLogs strictly backend-only
  await assertFails(
    updateDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'auditLogs', 'aud_alpha'), {
      details: 'Tampered',
    })
  );
  await assertFails(deleteDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'auditLogs', 'aud_alpha')));
  await assertFails(
    setDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'financialAuditLogs', 'faud_client'), {
      ownerId: 'uid_chair_a',
      action: 'COMMISSION_APPROVED',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'securityAuditLogs', 'saud_client'), {
      ownerId: 'uid_chair_a',
      action: 'ROLE_ASSIGNED',
      createdAt: serverTimestamp(),
    })
  );
});

// -----------------------------------------------------------------------------
// CHAIRMAN CROSS-WORKSPACE & PERSONAL WORKSPACE COMPATIBILITY (15–16)
// -----------------------------------------------------------------------------

test('15. Chairman accesses enterprise-wide ws_org_a records and is strictly blocked from ws_org_b', async () => {
  const chairADb = authedDb('uid_chair_a', true);

  await assertSucceeds(getDocs(collection(chairADb, 'workspaces', 'ws_org_a', 'leads')));
  await assertSucceeds(getDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'leads', 'lead_north')));
  await assertSucceeds(getDoc(doc(chairADb, 'workspaces', 'ws_org_a', 'securityAuditLogs', 'saud_1')));

  // Cross-workspace access strictly denied
  await assertFails(getDoc(doc(chairADb, 'workspaces', 'ws_org_b')));
  await assertFails(getDoc(doc(chairADb, 'workspaces', 'ws_org_b', 'ventures', 'v_other_org')));
});

test('16. Personal workspace sync (ws_{uid}) works with linked bookings, allowlisted audit logs, and zero financial privileges', async () => {
  const userDb = authedDb('uid_solo_user', true);
  const wsId = 'ws_uid_solo_user';

  for (const sub of ['ventures', 'leads', 'bookings', 'payments', 'commissions', 'auditLogs']) {
    await assertSucceeds(
      getDocs(
        query(collection(userDb, 'workspaces', wsId, sub), where('ownerId', '==', 'uid_solo_user'), limit(50))
      )
    );
  }

  await assertSucceeds(
    setDoc(doc(userDb, 'users', 'uid_solo_user'), {
      uid: 'uid_solo_user',
      displayName: 'Solo Verified User',
      email: 'solo@ajarealventures.com',
      photoURL: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(userDb, 'workspaces', wsId), {
      ownerId: 'uid_solo_user',
      name: 'Solo Workspace',
      activeRoleLabel: 'CUSTOMER',
      ccCommissionPercent: 0,
      emailEnabled: false,
      smsEnabled: false,
      whatsappConsent: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Create PENDING_APPROVAL booking, then linked PENDING payment (MED-01), then allowlisted audit log (HIGH-03)
  await assertSucceeds(
    setDoc(doc(userDb, 'workspaces', wsId, 'bookings', 'BK-SOLO-1'), {
      ownerId: 'uid_solo_user',
      bookingId: 'BK-SOLO-1',
      ventureId: 'v_amaravati',
      plotNumber: 'S-01',
      customerName: 'Solo Buyer',
      agentMemberId: 'AJA000011',
      areaSqYd: 200,
      rateColumn: 2000,
      agreementAmount: 4000000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(userDb, 'workspaces', wsId, 'payments', 'PAY-SOLO-1'), {
      ownerId: 'uid_solo_user',
      paymentId: 'PAY-SOLO-1',
      bookingId: 'BK-SOLO-1',
      customerName: 'Solo Buyer',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-SOLO-1',
      status: 'PENDING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(userDb, 'workspaces', wsId, 'auditLogs', 'aud_solo_1'), {
      ownerId: 'uid_solo_user',
      actorUid: 'uid_solo_user',
      source: 'CLIENT_APP',
      action: 'WORKSPACE_SYNCED',
      entityRef: 'BK-SOLO-1',
      details: 'Personal sync test',
      actorName: 'Solo User',
      createdAt: serverTimestamp(),
    })
  );

  // Payment without existing booking -> DENIED (MED-01)
  await assertFails(
    setDoc(doc(userDb, 'workspaces', wsId, 'payments', 'PAY-SOLO-GHOST'), {
      ownerId: 'uid_solo_user',
      paymentId: 'PAY-SOLO-GHOST',
      bookingId: 'BK-NONEXISTENT',
      customerName: 'Solo Buyer',
      amount: 100000,
      method: 'UPI',
      reference: 'UPI-BAD',
      status: 'PENDING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Tampering ccCommissionPercent != 0, writing commissions, or reading ws_org_a -> DENIED
  await assertFails(
    updateDoc(doc(userDb, 'workspaces', wsId), {
      ccCommissionPercent: 5,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(userDb, 'workspaces', wsId, 'commissions', 'c_solo'), {
      ownerId: 'uid_solo_user',
      commissionId: 'C-SOLO',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(getDoc(doc(userDb, 'workspaces', 'ws_org_a')));
});
