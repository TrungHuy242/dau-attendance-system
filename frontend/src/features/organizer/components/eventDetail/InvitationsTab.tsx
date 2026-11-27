import { useState } from 'react';
import { App, Button, Card, Flex, Skeleton } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import type { AddInvitationInput, Event, Invitation } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import type { EventPermissions } from '@/shared/utils/eventAccess';
import { INVITATIONS_TAB_LABEL as L } from '../../constants/labels';
import {
  useAddInvitation,
  useDeleteInvitation,
  useInvitations,
  useUpdateInvitation,
} from '../../hooks/useInvitations';
import { ImportInvitationsModal } from './ImportInvitationsModal';
import { InvitationFormModal } from './InvitationFormModal';
import { InvitationStats, InvitationStatusTag } from './InvitationStats';
import { invitationTimeColumns } from './invitationTimeColumns';

export function InvitationsTab({
  event,
  permissions,
}: {
  event: Event;
  permissions: EventPermissions;
}) {
  const { message } = App.useApp();
  const invitationsQuery = useInvitations(event.id);
  const addMutation = useAddInvitation(event.id);
  const updateMutation = useUpdateInvitation(event.id);
  const deleteMutation = useDeleteInvitation(event.id);

  const [formOpen, setFormOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<Invitation | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [invToDelete, setInvToDelete] = useState<Invitation | null>(null);

  const canManage = permissions.canManageInvitations;
  const rows = invitationsQuery.data ?? [];

  const handleFormSubmit = (values: AddInvitationInput) => {
    if (editingInv) {
      updateMutation.mutate(
        { invitationId: editingInv.id, body: values },
        {
          onSuccess: () => {
            message.success(L.editSuccess);
            setFormOpen(false);
            setEditingInv(null);
          },
          onError: (err) => message.error(apiErrorMessage(err)),
        },
      );
    } else {
      addMutation.mutate(values, {
        onSuccess: () => {
          message.success(L.addSuccess);
          setFormOpen(false);
        },
        onError: (err) => message.error(apiErrorMessage(err)),
      });
    }
  };

  const handleConfirmDelete = () => {
    if (!invToDelete) return;
    deleteMutation.mutate(invToDelete.id, {
      onSuccess: () => {
        message.success(L.deleteSuccess);
        setInvToDelete(null);
      },
      onError: (err) => message.error(apiErrorMessage(err)),
    });
  };

  const allNullEmail = rows.length > 0 && rows.every((r) => r.email === null);

  const columns: ColumnsType<Invitation> = [
    {
      title: L.colFullName,
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
    },
    ...(!allNullEmail
      ? [
          {
            title: L.colEmail,
            dataIndex: 'email',
            key: 'email',
            render: (v: string | null) => v ?? '—',
          },
        ]
      : []),
    {
      title: L.colOrganization,
      dataIndex: 'organization',
      key: 'organization',
    },
    {
      title: L.colStatus,
      dataIndex: 'status',
      key: 'status',
      render: (status: Invitation['status']) => <InvitationStatusTag status={status} />,
    },
    ...invitationTimeColumns,
    {
      title: L.colNote,
      dataIndex: 'note',
      key: 'note',
      render: (v: string | null) => v ?? '—',
    },
  ];

  if (canManage) {
    columns.push({
      title: L.colActions,
      key: 'actions',
      align: 'right',
      // DataTable cuon ngang theo noi dung (scroll x max-content): ghim cot nay de nut Sua / Xoa luon nhin thay.
      fixed: 'right',
      render: (_, inv) => (
        <Flex gap={SPACE.xs} justify="flex-end">
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingInv(inv);
              setFormOpen(true);
            }}
          >
            {L.actionEdit}
          </Button>
          <Button
            size="small"
            type="link"
            danger
            icon={<DeleteOutlined />}
            onClick={() => setInvToDelete(inv)}
          >
            {L.actionDelete}
          </Button>
        </Flex>
      ),
    });
  }

  let tableContent;
  if (invitationsQuery.isPending) {
    tableContent = (
      <Card size="small">
        <Skeleton active paragraph={{ rows: 4 }} />
      </Card>
    );
  } else if (invitationsQuery.isError) {
    tableContent = (
      <ErrorState
        title={L.errorTitle}
        description={apiErrorMessage(invitationsQuery.error, L.errorDescription)}
        onRetry={() => void invitationsQuery.refetch()}
      />
    );
  } else if (rows.length === 0) {
    tableContent = <EmptyState description={L.empty} />;
  } else {
    tableContent = (
      <DataTable<Invitation>
        rowKey="id"
        columns={columns}
        dataSource={rows}
        pageSize={20}
      />
    );
  }

  return (
    <Flex vertical gap={SPACE.base}>
      <InvitationStats rows={rows} />

      {canManage && (
        <Flex gap={SPACE.xs}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingInv(null);
              setFormOpen(true);
            }}
          >
            {L.add}
          </Button>
          <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
            {L.importCsv}
          </Button>
        </Flex>
      )}

      <Card size="small" title={L.tabTitle}>
        {tableContent}
      </Card>

      <InvitationFormModal
        open={formOpen}
        initialData={editingInv}
        confirmLoading={addMutation.isPending || updateMutation.isPending}
        onCancel={() => {
          setFormOpen(false);
          setEditingInv(null);
        }}
        onSubmit={handleFormSubmit}
      />

      <ImportInvitationsModal
        eventId={event.id}
        open={importOpen}
        onCancel={() => setImportOpen(false)}
      />

      <ConfirmDialog
        open={invToDelete !== null}
        title={L.deleteConfirmTitle}
        content={invToDelete ? L.deleteConfirmContent(invToDelete.fullName) : ''}
        okText={L.deleteOk}
        danger
        confirmLoading={deleteMutation.isPending}
        onCancel={() => setInvToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </Flex>
  );
}
