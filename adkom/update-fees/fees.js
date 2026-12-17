// Real Adkom fee setup, read 2026-12-09 from production (read-only, via BlipBot python sandbox)
// Model: billboard-server web/billboards/apps/adkom/models.py (Fee) + fee_json.read_rows.
// Order = what GET /acme/orgs/:org/fees/ returns: newest first (order_by "-created").
// Percentages are fractions, as the API sends them. Tier upTo null = "Above".
(function () {
  const techTiers = [
    [1000, .43], [5000, .43], [10000, .40], [25000, .35], [40000, .30], [55000, .275], [70000, .25],
    [85000, .225], [100000, .20], [115000, .175], [130000, .15], [145000, .125], [160000, .11],
    [175000, .11], [190000, .11], [205000, .11], [220000, .11], [235000, .11], [250000, .11], [null, .11],
  ];
  const wppTiers = [
    [1000, .25], [5000, .25], [10000, .25], [25000, .25], [40000, .25], [55000, .25], [70000, .25],
    [85000, .20], [100000, .20], [115000, .175], [130000, .15], [145000, .125], [160000, .11],
    [175000, .11], [190000, .11], [205000, .11], [220000, .11], [235000, .11], [250000, .11], [null, .11],
  ];
  const tiers = (t) => t.map(([upTo, rate]) => ({ upTo, rate }));
  window.ADKOM_FEES = [
    { id: 'tech-wpp', name: 'Tech Fee WPP', created: '2026-04-25', type: 'PER_PERIOD', rateType: 'TIERED', rate: tiers(wppTiers),
      protected: true, addedByDefault: true, condition: { field: 'agency', operator: 'IS', values: ['WPP Media'] } },
    { id: 'tax', name: 'Tax', created: '2025-10-03', type: 'PER_PERIOD', rateType: 'PERCENTAGE', rate: 0,
      protected: false, addedByDefault: true, condition: null },
    { id: 'tech', name: 'Tech Fee', created: '2024-10-02', type: 'PER_PERIOD', rateType: 'TIERED', rate: tiers(techTiers),
      protected: true, addedByDefault: true, condition: { field: 'agency', operator: 'IS_NOT', values: ['WPP Media'] } },
    { id: 'measurement', name: 'Measurement Fee', created: '2024-06-12', type: 'PER_PERIOD', rateType: 'FIXED', rate: 22,
      protected: true, addedByDefault: false, condition: null },
    { id: 'talon', name: 'Talon Fee', created: '2024-06-12', type: 'PER_PERIOD', rateType: 'FIXED', rate: 0,
      protected: false, addedByDefault: false, condition: null },
    { id: 'photo', name: 'Photo Fee', created: '2024-06-12', type: 'PER_PERIOD', rateType: 'FIXED', rate: 175,
      protected: true, addedByDefault: true, condition: null },
  ];
})();
