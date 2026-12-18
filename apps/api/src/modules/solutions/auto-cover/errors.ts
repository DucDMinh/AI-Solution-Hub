// Mã lỗi dùng chung cho pipeline tự lấy ảnh (CR-069). Mỗi nguồn thất bại được runner đếm
// thành một cảnh báo tổng hợp; `message` chỉ để log, không bao giờ đưa vào DTO đồng bộ.
export type AutoCoverFailure =
  | 'invalid_url'
  | 'blocked_address'
  | 'dns_failed'
  | 'timeout'
  | 'too_many_redirects'
  | 'http_status'
  | 'too_large'
  | 'unsupported_encoding'
  | 'network'
  | 'no_image';

export class AutoCoverError extends Error {
  readonly reason: AutoCoverFailure;

  constructor(reason: AutoCoverFailure, message?: string) {
    super(message ?? reason);
    this.name = 'AutoCoverError';
    this.reason = reason;
  }
}
