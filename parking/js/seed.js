// seed.js — fictional sample tickets loaded on the first visit (and by
// "Reset sample data"). Plates are made up; no real vehicles or people.
// With the demo clock at 18:00 they cover every status the rules can give.

export const SAMPLE_TICKETS = Object.freeze([
  { id: 'PK1001', plate: 'D 48213', vehicle: 'Car', zone: 'A', entry: '08:10', exit: '09:05', permit: false },
  { id: 'PK1002', plate: 'K 77120', vehicle: 'SUV', zone: 'B', entry: '07:30', exit: '16:45', permit: false },
  { id: 'PK1003', plate: 'F 30551', vehicle: 'Car', zone: 'A', entry: '09:00', exit: '', permit: false },
  { id: 'PK1004', plate: 'M 9921', vehicle: 'Motorbike', zone: 'A', entry: '12:20', exit: '12:31', permit: false },
  { id: 'PK1005', plate: 'E 60072', vehicle: 'Electric', zone: 'EV', entry: '13:15', exit: '15:40', permit: false },
  { id: 'PK1006', plate: 'B 21468', vehicle: 'Car', zone: 'EV', entry: '16:05', exit: '', permit: false },
  { id: 'PK1007', plate: 'P 11', vehicle: 'Car', zone: 'VIP', entry: '08:00', exit: '17:30', permit: true },
  { id: 'PK1008', plate: 'S 5402', vehicle: 'SUV', zone: 'VIP', entry: '14:00', exit: '15:10', permit: false },
  { id: 'PK1009', plate: 'H 70315', vehicle: 'Car', zone: 'B', entry: '10:45', exit: '', permit: false },
  { id: 'PK1010', plate: 'A 88004', vehicle: 'Electric', zone: 'A', entry: '11:50', exit: '16:20', permit: false },
  { id: 'PK1011', plate: 'G 3307', vehicle: 'Motorbike', zone: 'B', entry: '17:40', exit: '', permit: false },
  { id: 'PK1012', plate: 'N 52190', vehicle: 'SUV', zone: 'A', entry: '06:15', exit: '17:45', permit: false },
]);
