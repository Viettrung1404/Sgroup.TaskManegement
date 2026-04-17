import { apiFactory, API_ENDPOINTS } from '@/shared/api';
import type { ServiceResponse } from '@/shared/model/service-response';
import type {
  CardAction,
  CardAttachment,
  CardCheckItem,
  CardChecklist,
  CardDetail,
  ListCard,
} from '@/shared/types';

export interface CreateCardRequest {
  listId: string;
  title: string;
  description?: string;
  position?: number;
  boardId?: string;
}

export interface UpdateCardRequest {
  title?: string;
  description?: string;
  position?: number;
  listId?: string;
  boardId?: string;
  start?: string | null;
  due?: string | null;
  isArchived?: boolean;
  isCompleted?: boolean;
}

export interface CreateChecklistRequest {
  name: string;
  position?: number;
}

export interface UpdateChecklistRequest {
  name?: string;
  position?: number;
}

export interface CreateCheckItemRequest {
  name: string;
  position?: number;
  isChecked?: boolean;
}

export interface UpdateCheckItemRequest {
  name?: string;
  position?: number;
  isChecked?: boolean;
}

interface MutationOptions {
  clientOperationId?: string;
}

export const cardService = {
  getById: async (cardId: string): Promise<ServiceResponse<CardDetail>> => {
    return apiFactory.get(API_ENDPOINTS.CARDS.BY_ID(cardId), {
      fields: 'id,title,description,position,listId,boardId,start,due,labels,members',
    });
  },

  create: async (data: CreateCardRequest): Promise<ServiceResponse<ListCard>> => {
    return apiFactory.post(API_ENDPOINTS.CARDS.BASE, data);
  },

  update: async (
    cardId: string,
    data: UpdateCardRequest,
    options?: MutationOptions
  ): Promise<ServiceResponse<ListCard>> => {
    return apiFactory.put(API_ENDPOINTS.CARDS.BY_ID(cardId), data, {
      headers: options?.clientOperationId
        ? { 'x-client-operation-id': options.clientOperationId }
        : undefined,
    });
  },

  delete: async (cardId: string): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.CARDS.BY_ID(cardId));
  },

  addLabel: async (cardId: string, labelId: string): Promise<ServiceResponse<null>> => {
    return apiFactory.post(API_ENDPOINTS.CARDS.LABEL(cardId, labelId));
  },

  removeLabel: async (cardId: string, labelId: string): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.CARDS.LABEL(cardId, labelId));
  },

  addMember: async (cardId: string, memberId: string): Promise<ServiceResponse<null>> => {
    return apiFactory.post(API_ENDPOINTS.CARDS.MEMBER(cardId, memberId));
  },

  removeMember: async (cardId: string, memberId: string): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.CARDS.MEMBER(cardId, memberId));
  },

  getActions: async (
    cardId: string,
    params?: { filter?: string; page?: number }
  ): Promise<ServiceResponse<{ actions: CardAction[]; total: number }>> => {
    return apiFactory.get(API_ENDPOINTS.CARDS.ACTIONS(cardId), params);
  },

  createComment: async (
    cardId: string,
    text: string
  ): Promise<ServiceResponse<CardAction>> => {
    return apiFactory.post(API_ENDPOINTS.CARDS.ACTIONS_COMMENTS(cardId), { text });
  },

  updateComment: async (
    cardId: string,
    actionId: string,
    text: string
  ): Promise<ServiceResponse<CardAction>> => {
    return apiFactory.put(API_ENDPOINTS.CARDS.ACTION_COMMENT(cardId, actionId), {
      text,
    });
  },

  deleteComment: async (
    cardId: string,
    actionId: string
  ): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.CARDS.ACTION_COMMENT(cardId, actionId));
  },

  getAttachments: async (
    cardId: string
  ): Promise<ServiceResponse<CardAttachment[]>> => {
    return apiFactory.get(API_ENDPOINTS.CARDS.ATTACHMENTS(cardId));
  },

  addAttachment: async (
    cardId: string,
    data: { name: string; file: File; setCover?: boolean }
  ): Promise<ServiceResponse<CardAttachment>> => {
    return apiFactory.postFormData(API_ENDPOINTS.CARDS.ATTACHMENTS(cardId), {
      name: data.name,
      file: data.file,
      setCover: typeof data.setCover === 'boolean' ? String(data.setCover) : undefined,
    });
  },

  removeAttachment: async (
    cardId: string,
    attachmentId: string
  ): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.CARDS.ATTACHMENT(cardId, attachmentId));
  },

  getChecklists: async (
    cardId: string
  ): Promise<ServiceResponse<CardChecklist[]>> => {
    return apiFactory.get(API_ENDPOINTS.CARDS.CHECKLISTS(cardId), {
      checkItems: true,
    });
  },

  createChecklist: async (
    cardId: string,
    data: CreateChecklistRequest
  ): Promise<ServiceResponse<CardChecklist>> => {
    return apiFactory.post(API_ENDPOINTS.CARDS.CHECKLISTS(cardId), data);
  },

  updateChecklist: async (
    cardId: string,
    checklistId: string,
    data: UpdateChecklistRequest
  ): Promise<ServiceResponse<CardChecklist>> => {
    return apiFactory.put(API_ENDPOINTS.CARDS.CHECKLIST(cardId, checklistId), data);
  },

  deleteChecklist: async (
    cardId: string,
    checklistId: string
  ): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.CARDS.CHECKLIST(cardId, checklistId));
  },

  createCheckItem: async (
    cardId: string,
    checklistId: string,
    data: CreateCheckItemRequest
  ): Promise<ServiceResponse<CardCheckItem>> => {
    return apiFactory.post(API_ENDPOINTS.CARDS.CHECK_ITEMS(cardId, checklistId), data);
  },

  updateCheckItem: async (
    cardId: string,
    checklistId: string,
    checkItemId: string,
    data: UpdateCheckItemRequest
  ): Promise<ServiceResponse<CardCheckItem>> => {
    return apiFactory.put(
      API_ENDPOINTS.CARDS.CHECK_ITEM(cardId, checklistId, checkItemId),
      data
    );
  },

  deleteCheckItem: async (
    cardId: string,
    checklistId: string,
    checkItemId: string
  ): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(
      API_ENDPOINTS.CARDS.CHECK_ITEM(cardId, checklistId, checkItemId)
    );
  },
};
