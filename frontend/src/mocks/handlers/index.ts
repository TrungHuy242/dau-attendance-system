import { adminHandlers } from './admin';
import { authHandlers } from './auth';
import { lecturerHandlers } from './lecturer';
import { recognizeHandlers } from './recognize';
import { reportHandlers } from './reports';
import { studentHandlers } from './student';

/**
 * Thu tu quan trong: MSW chon handler KHOP DAU TIEN.
 * `reports` phai dung truoc `lecturer` vi `/reports/attendance/export` se bi
 * cac pattern rong hon nuot mat neu dat sau.
 */
export const handlers = [
  ...authHandlers,
  ...reportHandlers,
  ...recognizeHandlers,
  ...lecturerHandlers,
  ...adminHandlers,
  ...studentHandlers,
];
