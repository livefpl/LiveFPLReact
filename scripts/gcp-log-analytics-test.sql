SELECT COUNT(*) AS request_count
FROM `eternal-byte-286706.global._Default._AllLogs`
WHERE timestamp >= TIMESTAMP('2026-08-01')
  AND timestamp < TIMESTAMP('2026-08-26')
  AND resource.type = 'cloud_run_revision'
  AND resource.labels.service_name = 'livefpl-api'
  AND REGEXP_CONTAINS(http_request.request_url, r'/LH_api2/[0-9]+')
