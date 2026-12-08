using System.Text.Json.Serialization;

namespace QueueApi.DTOs;

public class SetOpenRequest
{
    [JsonRequired]
    public bool IsOpen { get; set; }
}
