import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUsername,
  buildEitaaUrl,
  findBookingConflicts,
  isDueForRemoval,
  isEndingSoon,
  computeEngagementRate,
  computeDashboardMetrics,
  generateExchangeListText,
  validateChannelInput,
  validateBookingInput,
  type Booking,
  type Channel,
} from './domain';

const sampleChannels: Channel[] = [
  {
    id: 'own-1',
    title: 'تکنو پلاس',
    username: '@techno_plus',
    ownership: 'own',
    category: 'فناوری',
    members: 40000,
    avgViews24h: 10000,
    trustScore: 5,
    createdAt: '2026-12-16T08:00:00.000Z',
  },
  {
    id: 'partner-1',
    title: 'کتاب‌خوانی روز',
    username: '@ketab_rooz',
    ownership: 'partner',
    category: 'آموزشی',
    members: 20000,
    avgViews24h: 5000,
    trustScore: 4,
    createdAt: '2026-12-16T08:00:00.000Z',
  },
];

const sampleBookings: Booking[] = [
  {
    id: 'b-1',
    kind: 'paid_ad',
    ownChannelId: 'own-1',
    partnerTitle: 'دوره برنامه‌نویسی',
    partnerUsername: '@code_academy',
    bannerTitle: 'تخفیف یلدا',
    startAt: '2026-12-16T10:00:00.000Z',
    durationHours: 4,
    status: 'live',
    priceToman: 450000,
    paymentStatus: 'paid',
    createdAt: '2026-12-16T09:00:00.000Z',
  },
  {
    id: 'b-2',
    kind: 'exchange',
    exchangeMode: 'night',
    ownChannelId: 'own-1',
    partnerChannelId: 'partner-1',
    partnerTitle: 'کتاب‌خوانی روز',
    partnerUsername: '@ketab_rooz',
    bannerTitle: 'تبادل شبانه کتاب',
    startAt: '2026-12-16T20:00:00.000Z',
    durationHours: 12,
    status: 'scheduled',
    priceToman: 0,
    paymentStatus: 'barter',
    createdAt: '2026-12-16T09:30:00.000Z',
  },
  {
    id: 'b-3',
    kind: 'paid_ad',
    ownChannelId: 'own-1',
    partnerTitle: 'فروشگاه قلم',
    partnerUsername: '@ghalam_shop',
    bannerTitle: 'لوازم تحریر',
    startAt: '2026-12-16T15:00:00.000Z',
    durationHours: 2,
    status: 'cancelled',
    priceToman: 300000,
    paymentStatus: 'unpaid',
    createdAt: '2026-12-16T09:45:00.000Z',
  },
];

test('normalizeUsername and buildEitaaUrl clean URLs and @handles', () => {
  assert.equal(normalizeUsername('https://eitaa.com/techno_plus/123'), '@techno_plus');
  assert.equal(normalizeUsername('  @my_channel  '), '@my_channel');
  assert.equal(normalizeUsername('plain_handle'), '@plain_handle');
  assert.equal(buildEitaaUrl('@my_channel'), 'https://eitaa.com/my_channel');
  assert.equal(buildEitaaUrl('https://eitaa.com/my_channel/45'), 'https://eitaa.com/my_channel/45');
});

test('findBookingConflicts detects overlapping slots on same own channel and ignores cancelled/different slots', () => {
  const overlapping = findBookingConflicts(sampleBookings, {
    ownChannelId: 'own-1',
    startAt: '2026-12-16T12:00:00.000Z',
    durationHours: 3,
  });
  assert.equal(overlapping.length, 1);
  assert.equal(overlapping[0].id, 'b-1');

  // Overlaps only with cancelled b-3 -> should return 0 conflicts
  const nonConflict = findBookingConflicts(sampleBookings, {
    ownChannelId: 'own-1',
    startAt: '2026-12-16T15:00:00.000Z',
    durationHours: 2,
  });
  assert.equal(nonConflict.length, 0);

  // Editing b-1 itself should not conflict with itself
  const selfEdit = findBookingConflicts(sampleBookings, {
    id: 'b-1',
    ownChannelId: 'own-1',
    startAt: '2026-12-16T10:00:00.000Z',
    durationHours: 4,
  });
  assert.equal(selfEdit.length, 0);
});

test('isDueForRemoval and isEndingSoon track live booking end times accurately', () => {
  const b1 = sampleBookings[0]; // live 10:00 + 4h = 14:00
  const at1345 = new Date('2026-12-16T13:45:00.000Z').getTime();
  const at1405 = new Date('2026-12-16T14:05:00.000Z').getTime();

  assert.equal(isDueForRemoval(b1, at1345), false);
  assert.equal(isEndingSoon(b1, at1345, 30), true);
  assert.equal(isDueForRemoval(b1, at1405), true);
  assert.equal(isEndingSoon(b1, at1405, 30), false);
});

test('computeEngagementRate and computeDashboardMetrics calculate accurate figures', () => {
  assert.equal(computeEngagementRate(10000, 40000), 25);
  assert.equal(computeEngagementRate(1000, 0), 0);

  const at1405 = new Date('2026-12-16T14:05:00.000Z').getTime();
  const metrics = computeDashboardMetrics(sampleBookings, sampleChannels, at1405);
  assert.equal(metrics.totalRevenueToman, 450000);
  assert.equal(metrics.pendingPaymentToman, 0);
  assert.equal(metrics.liveCount, 1);
  assert.equal(metrics.dueRemovalCount, 1);
  assert.equal(metrics.scheduledCount, 1);
  assert.equal(metrics.ownChannelsCount, 1);
  assert.equal(metrics.partnerChannelsCount, 1);
});

test('generateExchangeListText includes header, channels, handles, and footer', () => {
  const text = generateExchangeListText({
    headerTitle: 'لیست کانال‌های برتر امشب',
    footerText: 'حتما عضو شوید',
    ownChannel: sampleChannels[0],
    partners: [sampleChannels[1]],
    timeWindowLabel: '۲۲ تا ۸ صبح',
  });
  assert.match(text, /لیست کانال‌های برتر امشب/);
  assert.match(text, /@techno_plus/);
  assert.match(text, /@ketab_rooz/);
  assert.match(text, /حتما عضو شوید/);
});

test('validators catch missing required inputs', () => {
  const chBad = validateChannelInput({ title: '', username: '@a', members: -1, avgViews24h: 0 });
  assert.equal(chBad.valid, false);
  assert.ok(chBad.errors.title);
  assert.ok(chBad.errors.username);
  assert.ok(chBad.errors.members);

  const bkBad = validateBookingInput({
    kind: 'paid_ad',
    ownChannelId: '',
    partnerTitle: '',
    partnerUsername: '',
    bannerTitle: '',
    startAt: 'invalid',
    durationHours: 0,
    priceToman: -100,
  });
  assert.equal(bkBad.valid, false);
  assert.ok(bkBad.errors.ownChannelId);
  assert.ok(bkBad.errors.partnerTitle);
  assert.ok(bkBad.errors.durationHours);
});
