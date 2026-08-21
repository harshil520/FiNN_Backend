import { Test, TestingModule } from '@nestjs/testing';
import { TimelineService } from './timeline.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';

describe('TimelineService', () => {
  let service: TimelineService;
  let supabaseService: Partial<SupabaseService>;

  const mockAdminClient = {
    from: jest.fn(),
  };

  beforeEach(async () => {
    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TimelineService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<TimelineService>(TimelineService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getTimeline', () => {
    it('should aggregate transactions, loans, assets, and pending items into unified timeline', async () => {
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'transactions_raw') {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({
                data: [
                  {
                    id: 'tx-1',
                    date: '2026-08-20T10:00:00Z',
                    amount: 100,
                    type: 'expense',
                    notes: 'Lunch',
                  },
                ],
                error: null,
              }),
            }),
          };
        }
        if (table === 'loans') {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({
                data: [
                  {
                    id: 'loan-1',
                    person_name: 'John',
                    direction: 'Borrowed',
                    payments: [{ id: 'p-1', amount: 50, date: '2026-08-21T10:00:00Z', type: 'INTEREST' }],
                  },
                ],
                error: null,
              }),
            }),
          };
        }
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({ data: [], error: null }),
              then: (resolve: any) => resolve({ data: [], error: null }),
            }),
          }),
        };
      });

      const res = await service.getTimeline('user-1', {
        page: 1, limit: 10,
        offset: 0
      });
      expect(res.data.length).toBe(2);
      expect(res.data[0].id).toBe('p-1'); // latest date (Aug 21) comes first
      expect(res.data[1].id).toBe('tx-1'); // Aug 20 comes second
    });
  });
});
