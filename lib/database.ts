import type { Database as GeneratedDatabase, Json } from "./database.types";

export type { Json };

type GeneratedFunctions = GeneratedDatabase["public"]["Functions"];
type AdminManagementCommand = GeneratedFunctions["admin_management_command"];

/**
 * 画面とサーバーで使う DB の型。生成した lib/database.types.ts をそのまま使い、
 * 生成では表せない点だけをここで上書きする（生成ファイルは手で編集しない。#55）。
 *
 * - admin_management_command の p_target_id: SQL の関数は、溶媒の追加（create_solvent）で null を受け取る
 *   （supabase/migrations/20261003010000_release_management.sql）。生成型は関数の引数を null 不可にするため、ここで null を許す。
 */
export type Database = Omit<GeneratedDatabase, "public"> & {
  public: Omit<GeneratedDatabase["public"], "Functions"> & {
    Functions: Omit<GeneratedFunctions, "admin_management_command"> & {
      admin_management_command: {
        Args: Omit<AdminManagementCommand["Args"], "p_target_id"> & { p_target_id: string | null };
        Returns: AdminManagementCommand["Returns"];
      };
    };
  };
};

/** RPC の jsonb 引数に渡すオブジェクト */
export type JsonPayload = { [key: string]: Json | undefined };
