export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      cash_shifts: {
        Row: {
          closed_at: string | null
          closing_amount_cents: number | null
          difference_cents: number | null
          expected_amount_cents: number | null
          id: string
          notes: string | null
          opened_at: string
          opening_amount_cents: number
          status: string
          user_id: string
        }
        Insert: {
          closed_at?: string | null
          closing_amount_cents?: number | null
          difference_cents?: number | null
          expected_amount_cents?: number | null
          id?: string
          notes?: string | null
          opened_at?: string
          opening_amount_cents?: number
          status?: string
          user_id: string
        }
        Update: {
          closed_at?: string | null
          closing_amount_cents?: number | null
          difference_cents?: number | null
          expected_amount_cents?: number | null
          id?: string
          notes?: string | null
          opened_at?: string
          opening_amount_cents?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_shifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          name: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      delivery_zones: {
        Row: {
          created_at: string | null
          estimated_minutes: number | null
          fee_cents: number
          id: string
          is_active: boolean | null
          min_free_delivery_cents: number | null
          name: string
          sort_order: number | null
        }
        Insert: {
          created_at?: string | null
          estimated_minutes?: number | null
          fee_cents?: number
          id?: string
          is_active?: boolean | null
          min_free_delivery_cents?: number | null
          name: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string | null
          estimated_minutes?: number | null
          fee_cents?: number
          id?: string
          is_active?: boolean | null
          min_free_delivery_cents?: number | null
          name?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          batch_id: string | null
          created_at: string | null
          id: string
          movement_type: string
          product_id: string
          quantity: number
          reason: string | null
          reference_id: string | null
          user_id: string | null
        }
        Insert: {
          batch_id?: string | null
          created_at?: string | null
          id?: string
          movement_type: string
          product_id: string
          quantity: number
          reason?: string | null
          reference_id?: string | null
          user_id?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string | null
          id?: string
          movement_type?: string
          product_id?: string
          quantity?: number
          reason?: string | null
          reference_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "product_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      online_order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string
          quantity: number
          subtotal_cents: number
          unit_price_cents: number
        }
        Insert: {
          id?: string
          order_id: string
          product_id: string
          quantity: number
          subtotal_cents: number
          unit_price_cents: number
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string
          quantity?: number
          subtotal_cents?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "online_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      online_orders: {
        Row: {
          client_business_name: string | null
          client_nit: string | null
          created_at: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delivery_address: string | null
          delivery_fee_cents: number
          delivery_notes: string | null
          delivery_type: string
          discount_cents: number
          id: string
          order_number: string | null
          payment_method: string
          payment_receipt_url: string | null
          payment_status: string
          rejection_reason: string | null
          sale_id: string | null
          status: string
          subtotal_cents: number
          total_cents: number
          updated_at: string | null
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          client_business_name?: string | null
          client_nit?: string | null
          created_at?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name: string
          customer_phone: string
          delivery_address?: string | null
          delivery_fee_cents?: number
          delivery_notes?: string | null
          delivery_type?: string
          discount_cents?: number
          id?: string
          order_number?: string | null
          payment_method?: string
          payment_receipt_url?: string | null
          payment_status?: string
          rejection_reason?: string | null
          sale_id?: string | null
          status?: string
          subtotal_cents: number
          total_cents: number
          updated_at?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          client_business_name?: string | null
          client_nit?: string | null
          created_at?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string
          customer_phone?: string
          delivery_address?: string | null
          delivery_fee_cents?: number
          delivery_notes?: string | null
          delivery_type?: string
          discount_cents?: number
          id?: string
          order_number?: string | null
          payment_method?: string
          payment_receipt_url?: string | null
          payment_status?: string
          rejection_reason?: string | null
          sale_id?: string | null
          status?: string
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "online_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          category: string | null
          created_at: string | null
          description: string | null
          id: string
          label: string | null
          name: string
        }
        Insert: {
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          label?: string | null
          name: string
        }
        Update: {
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          label?: string | null
          name?: string
        }
        Relationships: []
      }
      product_batches: {
        Row: {
          cost_cents: number
          created_at: string | null
          expiration_date: string | null
          id: string
          lot_number: string | null
          product_id: string
          stock: number
        }
        Insert: {
          cost_cents?: number
          created_at?: string | null
          expiration_date?: string | null
          id?: string
          lot_number?: string | null
          product_id: string
          stock?: number
        }
        Update: {
          cost_cents?: number
          created_at?: string | null
          expiration_date?: string | null
          id?: string
          lot_number?: string | null
          product_id?: string
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          created_at: string | null
          id: string
          image_url: string
          is_primary: boolean | null
          product_id: string
          sort_order: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          image_url: string
          is_primary?: boolean | null
          product_id: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          image_url?: string
          is_primary?: boolean | null
          product_id?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active_substance: string | null
          box_price_cents: number | null
          category_id: string | null
          cost_cents: number
          created_at: string | null
          description: string | null
          expiration_date: string | null
          id: string
          is_priority: boolean | null
          min_stock: number | null
          name: string
          pharmaceutical_form: string | null
          price_cents: number
          requires_prescription: boolean | null
          search_vector: unknown
          sku: string | null
          stock: number
          supplier_id: string | null
          updated_at: string | null
        }
        Insert: {
          active_substance?: string | null
          box_price_cents?: number | null
          category_id?: string | null
          cost_cents?: number
          created_at?: string | null
          description?: string | null
          expiration_date?: string | null
          id?: string
          is_priority?: boolean | null
          min_stock?: number | null
          name: string
          pharmaceutical_form?: string | null
          price_cents: number
          requires_prescription?: boolean | null
          search_vector?: unknown
          sku?: string | null
          stock?: number
          supplier_id?: string | null
          updated_at?: string | null
        }
        Update: {
          active_substance?: string | null
          box_price_cents?: number | null
          category_id?: string | null
          cost_cents?: number
          created_at?: string | null
          description?: string | null
          expiration_date?: string | null
          id?: string
          is_priority?: boolean | null
          min_stock?: number | null
          name?: string
          pharmaceutical_form?: string | null
          price_cents?: number
          requires_prescription?: boolean | null
          search_vector?: unknown
          sku?: string | null
          stock?: number
          supplier_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      promotion_products: {
        Row: {
          created_at: string | null
          product_id: string
          promotion_id: string
        }
        Insert: {
          created_at?: string | null
          product_id: string
          promotion_id: string
        }
        Update: {
          created_at?: string | null
          product_id?: string
          promotion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotion_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_products_promotion_id_fkey"
            columns: ["promotion_id"]
            isOneToOne: false
            referencedRelation: "promotions"
            referencedColumns: ["id"]
          },
        ]
      }
      promotions: {
        Row: {
          coupon_code: string | null
          created_at: string | null
          description: string | null
          discount_type: string
          discount_value: number
          ends_at: string | null
          id: string
          is_active: boolean | null
          min_purchase_cents: number | null
          starts_at: string
          title: string
        }
        Insert: {
          coupon_code?: string | null
          created_at?: string | null
          description?: string | null
          discount_type: string
          discount_value: number
          ends_at?: string | null
          id?: string
          is_active?: boolean | null
          min_purchase_cents?: number | null
          starts_at?: string
          title: string
        }
        Update: {
          coupon_code?: string | null
          created_at?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean | null
          min_purchase_cents?: number | null
          starts_at?: string
          title?: string
        }
        Relationships: []
      }
      quote_requests: {
        Row: {
          admin_notes: string | null
          attended_at: string | null
          attended_by: string | null
          created_at: string | null
          customer_name: string
          customer_phone: string
          id: string
          notes: string | null
          prescription_image_url: string | null
          quoted_total_cents: number | null
          status: string
        }
        Insert: {
          admin_notes?: string | null
          attended_at?: string | null
          attended_by?: string | null
          created_at?: string | null
          customer_name: string
          customer_phone: string
          id?: string
          notes?: string | null
          prescription_image_url?: string | null
          quoted_total_cents?: number | null
          status?: string
        }
        Update: {
          admin_notes?: string | null
          attended_at?: string | null
          attended_by?: string | null
          created_at?: string | null
          customer_name?: string
          customer_phone?: string
          id?: string
          notes?: string | null
          prescription_image_url?: string | null
          quoted_total_cents?: number | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_requests_attended_by_fkey"
            columns: ["attended_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string | null
          permission_id: string
          role_id: string
        }
        Insert: {
          created_at?: string | null
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string | null
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      sale_details: {
        Row: {
          batch_id: string | null
          id: string
          product_id: string
          quantity: number
          sale_id: string
          subtotal_cents: number
          unit_cost_cents: number | null
          unit_price_cents: number
        }
        Insert: {
          batch_id?: string | null
          id?: string
          product_id: string
          quantity: number
          sale_id: string
          subtotal_cents: number
          unit_cost_cents?: number | null
          unit_price_cents: number
        }
        Update: {
          batch_id?: string | null
          id?: string
          product_id?: string
          quantity?: number
          sale_id?: string
          subtotal_cents?: number
          unit_cost_cents?: number | null
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_details_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "product_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_details_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_details_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_details_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cash_shift_id: string | null
          change_amount_cents: number | null
          client_name: string | null
          client_nit: string | null
          created_at: string | null
          discount_cents: number | null
          discount_percent: number | null
          discount_reason: string | null
          discount_type: string | null
          id: string
          payment_method: string | null
          received_amount_cents: number | null
          status: string | null
          total_cents: number
          user_id: string
        }
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_shift_id?: string | null
          change_amount_cents?: number | null
          client_name?: string | null
          client_nit?: string | null
          created_at?: string | null
          discount_cents?: number | null
          discount_percent?: number | null
          discount_reason?: string | null
          discount_type?: string | null
          id?: string
          payment_method?: string | null
          received_amount_cents?: number | null
          status?: string | null
          total_cents: number
          user_id: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_shift_id?: string | null
          change_amount_cents?: number | null
          client_name?: string | null
          client_nit?: string | null
          created_at?: string | null
          discount_cents?: number | null
          discount_percent?: number | null
          discount_reason?: string | null
          discount_type?: string | null
          id?: string
          payment_method?: string | null
          received_amount_cents?: number | null
          status?: string | null
          total_cents?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_cash_shift_id_fkey"
            columns: ["cash_shift_id"]
            isOneToOne: false
            referencedRelation: "cash_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_banners: {
        Row: {
          created_at: string | null
          ends_at: string | null
          id: string
          image_url: string
          is_active: boolean | null
          link_url: string | null
          sort_order: number | null
          starts_at: string | null
          subtitle: string | null
          title: string
        }
        Insert: {
          created_at?: string | null
          ends_at?: string | null
          id?: string
          image_url: string
          is_active?: boolean | null
          link_url?: string | null
          sort_order?: number | null
          starts_at?: string | null
          subtitle?: string | null
          title: string
        }
        Update: {
          created_at?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string
          is_active?: boolean | null
          link_url?: string | null
          sort_order?: number | null
          starts_at?: string | null
          subtitle?: string | null
          title?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          address: string | null
          business_name: string
          created_at: string | null
          id: string
          nit: string | null
          payment_qr_url: string | null
          phone: string | null
          ticket_footer: string | null
          updated_at: string | null
        }
        Insert: {
          address?: string | null
          business_name?: string
          created_at?: string | null
          id?: string
          nit?: string | null
          payment_qr_url?: string | null
          phone?: string | null
          ticket_footer?: string | null
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          business_name?: string
          created_at?: string | null
          id?: string
          nit?: string | null
          payment_qr_url?: string | null
          phone?: string | null
          ticket_footer?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          contact_name: string | null
          contact_phone: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          nit: string | null
        }
        Insert: {
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          nit?: string | null
        }
        Update: {
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          nit?: string | null
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          created_at: string | null
          full_name: string
          id: string
          is_active: boolean | null
          role_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          full_name: string
          id: string
          is_active?: boolean | null
          role_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          full_name?: string
          id?: string
          is_active?: boolean | null
          role_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_products: {
        Row: {
          active_substance: string | null
          box_price_cents: number | null
          category_icon: string | null
          category_id: string | null
          category_image_url: string | null
          category_name: string | null
          created_at: string | null
          description: string | null
          expiration_date: string | null
          id: string | null
          is_priority: boolean | null
          name: string | null
          pharmaceutical_form: string | null
          price_cents: number | null
          requires_prescription: boolean | null
          search_vector: unknown
          sku: string | null
          stock: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_reset_user_password: {
        Args: { p_new_password: string; p_target_user_id: string }
        Returns: Json
      }
      cancel_online_order: {
        Args: { p_order_id: string; p_reason?: string; p_user_id: string }
        Returns: Json
      }
      cancel_sale: {
        Args: { p_reason?: string; p_sale_id: string; p_user_id: string }
        Returns: Json
      }
      confirm_online_order: {
        Args: {
          p_cash_shift_id?: string
          p_order_id: string
          p_user_id: string
        }
        Returns: Json
      }
      create_sale: {
        Args: {
          p_cash_shift_id?: string
          p_change_amount_cents?: number
          p_client_name?: string
          p_client_nit?: string
          p_discount_cents?: number
          p_discount_percent?: number
          p_discount_reason?: string
          p_discount_type?: string
          p_items: Json
          p_payment_method?: string
          p_received_amount_cents?: number
          p_user_id: string
        }
        Returns: Json
      }
      is_staff: { Args: never; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
