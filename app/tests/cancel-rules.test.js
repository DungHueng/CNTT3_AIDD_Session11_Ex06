// Canh ba tiêu chí trong docs/criteria.md bằng máy chủ thật, CSDL tạm và đồng hồ thật.
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {startTestServer} from './support/app-server.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// Ngày và giờ mà đồng hồ treo tường ở múi giờ timeZone (mặc định: múi giờ máy) chỉ tại thời điểm instant.
const wallClock = (instant, timeZone) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(instant).map(({type, value}) => [type, value]),
  );
  return {date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`};
};

// Khung giờ bắt đầu cách hiện tại offset mili giây. API đòi giờ kết thúc sau giờ bắt đầu trong cùng ngày,
// nên buổi rơi đúng 23:59 được lùi về 23:58.
const slotFromNow = (offset, timeZone) => {
  const {date, time} = wallClock(new Date(Date.now() + offset), timeZone);
  return {date, startTime: time === '23:59' ? '23:58' : time, endTime: '23:59'};
};

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

const bookingsTitled = async (server, title) =>
  (await server.listBookings()).filter((item) => item.title === title);

const bookOne = async (server, title, slot) => {
  assert.equal((await server.book({title, ...slot})).status, 201);
  return (await bookingsTitled(server, title))[0];
};

const bookWeekly = async (title, slot, weeks) => {
  assert.equal((await app.book({title, ...slot, repeatWeekly: true, weeks})).status, 201);
  return bookingsTitled(app, title);
};

const cancel = (server, id, scope = 'single') => server.api(`/api/bookings/${id}/cancel`, 'PATCH', {scope});

const statusesOf = async (title) => (await bookingsTitled(app, title)).map((item) => item.status);

const assertRejected = async (server, booking) => {
  const response = await cancel(server, booking.id);
  assert.equal(response.status, 409);
  assert.ok(response.body.error, 'phải có thông báo lỗi cho người dùng');
  assert.equal((await bookingsTitled(server, booking.title))[0].status, 'booked');
};

const assertCancelled = async (server, booking) => {
  const response = await cancel(server, booking.id);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.cancelledIds, [booking.id]);
  assert.equal((await bookingsTitled(server, booking.title))[0].status, 'cancelled');
};

test('C1: hủy được lịch ngày mai', async () => {
  await assertCancelled(app, await bookOne(app, 'C1 ngày mai', {...slotFromNow(DAY), roomId: 1}));
});

test('C1: hủy được lịch còn 90 phút nữa mới bắt đầu', async () => {
  await assertCancelled(app, await bookOne(app, 'C1 sắp tới', {...slotFromNow(90 * MINUTE), roomId: 2}));
});

test('C2: từ chối hủy lịch ngày hôm qua, lịch vẫn Đã đặt', async () => {
  await assertRejected(app, await bookOne(app, 'C2 hôm qua', {...slotFromNow(-DAY), roomId: 1}));
});

test('C2: từ chối hủy lịch bắt đầu đúng phút hiện tại', async () => {
  await assertRejected(app, await bookOne(app, 'C2 vừa bắt đầu', {...slotFromNow(0), roomId: 3}));
});

test('C2: từ chối hủy riêng một buổi đã qua của chuỗi lặp', async () => {
  const series = await bookWeekly('C2 chuỗi', {...slotFromNow(-10 * DAY), roomId: 1}, 3);
  assert.equal((await cancel(app, series[0].id)).status, 409);
  assert.deepEqual(await statusesOf('C2 chuỗi'), ['booked', 'booked', 'booked']);
});

// Hai múi giờ lệch nhau 25 tiếng: máy chạy test ở đâu thì ít nhất một phía cũng khác giờ máy chủ rõ rệt.
for (const timeZone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
  test(`C1 + C2: mốc bắt đầu tính theo giờ máy chủ (${timeZone})`, async () => {
    const server = await startTestServer({TZ: timeZone});
    try {
      await assertRejected(server, await bookOne(server, 'Đã bắt đầu', {...slotFromNow(-60 * MINUTE, timeZone), roomId: 1}));
      await assertCancelled(server, await bookOne(server, 'Chưa bắt đầu', {...slotFromNow(90 * MINUTE, timeZone), roomId: 2}));
    } finally {
      await server.stop();
    }
  });
}

test('C3: hủy các buổi còn lại từ buổi đã qua chỉ hủy buổi chưa bắt đầu', async () => {
  const series = await bookWeekly('C3 giữa chuỗi', {...slotFromNow(-8 * DAY), roomId: 2}, 4);
  const response = await cancel(app, series[0].id, 'following');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.cancelledIds, [series[2].id, series[3].id]);
  assert.deepEqual(await statusesOf('C3 giữa chuỗi'), ['booked', 'booked', 'cancelled', 'cancelled']);
});

test('C3: buổi hôm nay đã bắt đầu được giữ lại khi hủy các buổi còn lại', async () => {
  const series = await bookWeekly('C3 hôm nay', {...slotFromNow(0), roomId: 2}, 3);
  const response = await cancel(app, series[0].id, 'following');
  assert.equal(response.status, 200);
  assert.deepEqual(await statusesOf('C3 hôm nay'), ['booked', 'cancelled', 'cancelled']);
});

test('C2 + C3: cả chuỗi đã qua thì hủy các buổi còn lại bị từ chối', async () => {
  const series = await bookWeekly('C3 đã qua hết', {...slotFromNow(-8 * DAY), roomId: 3}, 2);
  assert.equal((await cancel(app, series[0].id, 'following')).status, 409);
  assert.deepEqual(await statusesOf('C3 đã qua hết'), ['booked', 'booked']);
});

test('C3: hủy các buổi còn lại từ buổi tương lai không đụng buổi trước đó', async () => {
  const series = await bookWeekly('C3 tương lai', {date: '2099-07-06', roomId: 1}, 3);
  const response = await cancel(app, series[1].id, 'following');
  assert.equal(response.status, 200);
  assert.deepEqual(await statusesOf('C3 tương lai'), ['booked', 'cancelled', 'cancelled']);
});
