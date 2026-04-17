import { apiFactory, API_ENDPOINTS } from '@/shared/api';
import type { ServiceResponse } from '@/shared/model/service-response';
import type { BoardList, ListCard } from '@/shared/types';

export interface CreateListRequest {
  title: string;
}

export interface UpdateListRequest {
  title: string;
}

export interface ReorderListRequest {
  prevPosition?: number | null;
  nextPosition?: number | null;
}

interface MutationOptions {
  clientOperationId?: string;
}

export const listService = {
  getByBoard: async (boardId: string): Promise<ServiceResponse<BoardList[]>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.LISTS(boardId));
  },

  create: async (
    boardId: string,
    data: CreateListRequest
  ): Promise<ServiceResponse<BoardList>> => {
    return apiFactory.post(API_ENDPOINTS.BOARDS.LISTS(boardId), data);
  },

  update: async (
    listId: string,
    data: UpdateListRequest
  ): Promise<ServiceResponse<BoardList>> => {
    return apiFactory.patch(API_ENDPOINTS.LISTS.BY_ID(listId), data);
  },

  reorder: async (
    listId: string,
    data: ReorderListRequest,
    options?: MutationOptions
  ): Promise<ServiceResponse<BoardList>> => {
    return apiFactory.patch(API_ENDPOINTS.LISTS.REORDER(listId), data, {
      headers: options?.clientOperationId
        ? { 'x-client-operation-id': options.clientOperationId }
        : undefined,
    });
  },

  getCards: async (listId: string): Promise<ServiceResponse<ListCard[]>> => {
    return apiFactory.get(API_ENDPOINTS.LISTS.CARDS(listId));
  },
};
