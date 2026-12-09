using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QueueApi.Migrations
{
    /// <inheritdoc />
    public partial class AddTicketSortOrder : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<long>(
                name: "SortOrder",
                schema: "queue",
                table: "tickets",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.Sql(
                """
                UPDATE queue.tickets AS ticket
                SET "SortOrder" = ranked.sort_order
                FROM (
                    SELECT "Id",
                           ROW_NUMBER() OVER (
                               PARTITION BY "QueueId", "TicketDate"
                               ORDER BY "CreatedAt", "Number"
                           ) AS sort_order
                    FROM queue.tickets
                ) AS ranked
                WHERE ticket."Id" = ranked."Id";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_tickets_QueueId_TicketDate_SortOrder",
                schema: "queue",
                table: "tickets",
                columns: new[] { "QueueId", "TicketDate", "SortOrder" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_tickets_sort_order",
                schema: "queue",
                table: "tickets",
                sql: "\"SortOrder\" > 0");

            migrationBuilder.AlterColumn<long>(
                name: "SortOrder",
                schema: "queue",
                table: "tickets",
                type: "bigint",
                nullable: false,
                oldClrType: typeof(long),
                oldType: "bigint",
                oldDefaultValue: 0L);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_tickets_QueueId_TicketDate_SortOrder",
                schema: "queue",
                table: "tickets");

            migrationBuilder.DropCheckConstraint(
                name: "CK_tickets_sort_order",
                schema: "queue",
                table: "tickets");

            migrationBuilder.DropColumn(
                name: "SortOrder",
                schema: "queue",
                table: "tickets");
        }
    }
}
